/**
 * AnestesioVolante - Controlador Principal da Aplicação (Líder / Orquestrador)
 * Integra Storage, DB, Calculators, Monitor/Chart, ExportPDF/DOCX e Views.
 * 100% Offline-First, zero dependências externas, sem ES modules.
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  var state = {
    activeTab: 'pacientes',
    searchQuery: '',
    timerHandle: null,
    chartInstance: null,
    chartYScale: 'auto',
    chartShowValues: 'latest',
    chartExpanded: false
  };

  function $(id) {
    return document.getElementById(id);
  }

  function esc(val) {
    return AV.Views ? AV.Views.esc(val) : String(val == null ? '' : val);
  }

  function nowHHMM() {
    var d = new Date();
    var h = d.getHours() < 10 ? '0' + d.getHours() : String(d.getHours());
    var m = d.getMinutes() < 10 ? '0' + d.getMinutes() : String(d.getMinutes());
    return h + ':' + m;
  }

  function showToast(msg, type) {
    var container = $('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    }, 3200);
  }

  function getActiveCase() {
    return AV.Storage.getActiveCase();
  }

  function saveAndRefresh(caseObj, skipTabRender) {
    if (caseObj) {
      AV.Storage.saveCase(caseObj);
    }
    renderBanner();
    if (!skipTabRender) {
      renderCurrentTab();
    }
  }

  // =========================================================================
  // Cabeçalho, Status Offline & Banner
  // =========================================================================

  function updateHeaderAndOfflineStatus() {
    var settings = AV.Storage.getSettings();
    var brandEl = $('header-brand-title');
    var subEl = $('header-anesthetist-sub');
    if (brandEl) brandEl.textContent = settings.brandName || 'AnestesioVolante';
    if (subEl) {
      var parts = [];
      if (settings.anesthetistName) parts.push(settings.anesthetistName);
      if (settings.crmv) parts.push(settings.crmv);
      subEl.textContent = parts.length ? parts.join(' • ') : 'Anestesia Vet Offline';
    }

    var badgeText = $('offline-status-text');
    if (badgeText) {
      badgeText.textContent = navigator.onLine ? 'Offline Ready' : 'Modo Offline';
    }
  }

  function renderBanner() {
    var banner = $('active-patient-banner');
    if (!banner) return;
    banner.innerHTML = AV.Views.renderPatientBanner(getActiveCase());
  }

  // =========================================================================
  // Navegação por Abas & Tema Híbrido
  // =========================================================================

  function switchTab(tabName) {
    state.activeTab = tabName;

    var navItems = document.querySelectorAll('.bottom-nav .nav-item');
    for (var i = 0; i < navItems.length; i++) {
      var isMatch = navItems[i].getAttribute('data-tab') === tabName;
      navItems[i].classList.toggle('active', isMatch);
    }

    var panels = document.querySelectorAll('.tab-panel');
    for (var j = 0; j < panels.length; j++) {
      var pMatch = panels[j].id === ('tab-' + tabName);
      panels[j].classList.toggle('active', pMatch);
    }

    document.body.classList.toggle('monitor-theme', tabName === 'monitor');

    renderCurrentTab();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function getTimerText(activeCase) {
    if (!activeCase || !AV.Monitor) return '00:00';
    if (activeCase.monitoringStartedAt) {
      var res = AV.Monitor.formatElapsedFrom(
        activeCase.monitoringStartedAt,
        activeCase.monitoringEndedAt || undefined
      );
      return (res && res.formatted) ? res.formatted : String(res || '00:00');
    }
    var mon = activeCase.monitoring;
    if (Array.isArray(mon) && mon.length > 0) {
      var lastMin = Number(mon[mon.length - 1].elapsedMin) || 0;
      return AV.Monitor.formatTimer(lastMin * 60 * 1000);
    }
    return '00:00';
  }

  function syncLiveTimerLoop() {
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    var activeCase = getActiveCase();
    if (state.activeTab === 'monitor' && activeCase && activeCase.monitoringStartedAt && !activeCase.monitoringEndedAt) {
      state.timerHandle = setInterval(function () {
        var el = $('monitor-timer-display');
        if (el) {
          el.textContent = getTimerText(getActiveCase());
        }
      }, 1000);
    }
  }

  function renderCurrentTab() {
    var activeCase = getActiveCase();
    var cases = AV.Storage.getCases();
    var settings = AV.Storage.getSettings();

    if (state.activeTab === 'pacientes') {
      $('tab-pacientes').innerHTML = AV.Views.renderPacientesTab(cases, activeCase, state.searchQuery);
    } else if (state.activeTab === 'pre') {
      $('tab-pre').innerHTML = AV.Views.renderPreAnestesicoTab(activeCase);
    } else if (state.activeTab === 'farmacos') {
      $('tab-farmacos').innerHTML = AV.Views.renderFarmacosTab(activeCase);
    } else if (state.activeTab === 'monitor') {
      var vis = AV.Monitor ? AV.Monitor.getVisibleSeries() : {};
      var chartPrefs = {
        yScaleMode: state.chartYScale,
        showValues: state.chartShowValues,
        expanded: state.chartExpanded
      };
      $('tab-monitor').innerHTML = AV.Views.renderMonitorTab(activeCase, getTimerText(activeCase), vis, chartPrefs);
      mountMonitorChart(activeCase);
    } else if (state.activeTab === 'exportar') {
      var previewUrl = '';
      if (activeCase && AV.Monitor && typeof AV.Monitor.exportChartImage === 'function') {
        try {
          var imgObj = AV.Monitor.exportChartImage(activeCase, { width: 1200, height: 640, theme: 'light', yScaleMode: state.chartYScale, showValues: state.chartShowValues });
          previewUrl = imgObj.pngDataUrl || '';
        } catch (e) {
          previewUrl = '';
        }
      }
      $('tab-exportar').innerHTML = AV.Views.renderExportarTab(activeCase, AV.Storage.getAllDrugs(), settings, previewUrl);
    }

    syncLiveTimerLoop();
  }

  function mountMonitorChart(activeCase) {
    var canvas = $('live-monitor-canvas');
    if (!canvas || !AV.Monitor) return;
    AV.Monitor.initChart(canvas, {
      theme: 'dark',
      caseData: activeCase,
      smooth: true,
      showLegend: false,
      yScaleMode: state.chartYScale,
      showValues: state.chartShowValues
    });
  }

  // =========================================================================
  // Modais (Bottom Sheets)
  // =========================================================================

  function openModal(title, bodyHtml, footerHtml) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHtml;
    $('modal-footer').innerHTML = footerHtml || '';
    var bd = $('modal-backdrop');
    bd.classList.add('open');
    bd.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    var bd = $('modal-backdrop');
    bd.classList.remove('open');
    bd.setAttribute('aria-hidden', 'true');
    $('modal-body').innerHTML = '';
    $('modal-footer').innerHTML = '';
  }

  function openNewPatientModal(existingCase) {
    var isEdit = Boolean(existingCase);
    var p = existingCase ? (existingCase.patient || {}) : {};
    var spId = p.species || 'canino';

    var body =
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Nome do Paciente *</label><input type="text" class="form-control" id="m-pat-name" value="' + esc(p.name || '') + '" placeholder="Ex: Luna" /></div>' +
        '<div class="form-group"><label class="form-label">Espécie</label>' +
          '<select class="form-select" id="m-pat-species">' + AV.Views.renderSpeciesOptions(spId) + '</select>' +
        '</div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label">Peso (kg) *</label><input type="number" step="0.01" min="0.02" class="form-control" id="m-pat-weight" value="' + esc(p.weightKg != null ? p.weightKg : 10) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Raça</label>' +
          '<input type="text" class="form-control" list="m-breed-list" id="m-pat-breed" value="' + esc(p.breed || '') + '" placeholder="Escolha/digite..." />' +
          '<span id="m-breed-datalist-wrap">' + AV.Views.renderBreedDatalist('m-breed-list', spId) + '</span>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Idade</label><input type="text" class="form-control" id="m-pat-age" value="' + esc(p.age || '') + '" placeholder="3 anos" /></div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Sexo</label>' +
          '<select class="form-select" id="m-pat-sex">' +
            '<option value=""' + (!p.sex ? ' selected' : '') + '>Selecionar...</option>' +
            '<option value="Macho Inteiro"' + (p.sex === 'Macho Inteiro' ? ' selected' : '') + '>Macho Inteiro</option>' +
            '<option value="Macho Castrado"' + (p.sex === 'Macho Castrado' ? ' selected' : '') + '>Macho Castrado</option>' +
            '<option value="Fêmea Inteira"' + (p.sex === 'Fêmea Inteira' ? ' selected' : '') + '>Fêmea Inteira</option>' +
            '<option value="Fêmea Castrada"' + (p.sex === 'Fêmea Castrada' ? ' selected' : '') + '>Fêmea Castrada</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Tutor</label><input type="text" class="form-control" id="m-pat-tutor" value="' + esc(p.tutorName || '') + '" placeholder="Nome do tutor" /></div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Procedimento</label><input type="text" class="form-control" id="m-pat-proc" value="' + esc(p.procedure || '') + '" placeholder="Ex: OSH, Profilaxia Dentária, Laparotomia..." /></div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Clínica / Hospital</label><input type="text" class="form-control" id="m-pat-clinic" value="' + esc(p.clinicName || '') + '" placeholder="Clínica contratante" /></div>' +
        '<div class="form-group"><label class="form-label">Cirurgião</label><input type="text" class="form-control" id="m-pat-vet" value="' + esc(p.veterinarian || '') + '" placeholder="Dr(a)..." /></div>' +
      '</div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-patient-btn">' + (isEdit ? 'Salvar Alterações' : 'Criar Ficha') + '</button>';

    openModal(isEdit ? 'Editar Paciente' : 'Novo Paciente', body, footer);

    $('m-pat-species').onchange = function () {
      $('m-breed-datalist-wrap').innerHTML = AV.Views.renderBreedDatalist('m-breed-list', $('m-pat-species').value);
    };

    $('m-cancel-btn').onclick = closeModal;
    $('m-save-patient-btn').onclick = function () {
      var name = $('m-pat-name').value.trim();
      var weight = parseFloat($('m-pat-weight').value) || 0;
      if (!name) {
        showToast('Informe o nome do paciente.', 'warning');
        return;
      }
      if (weight <= 0) {
        showToast('Informe um peso válido em kg.', 'warning');
        return;
      }

      var newSpecies = $('m-pat-species').value;
      var target = existingCase || AV.Storage.createEmptyCase();
      target.patient.name = name;
      target.patient.species = newSpecies;
      target.patient.weightKg = weight;
      target.patient.breed = $('m-pat-breed').value.trim();
      target.patient.age = $('m-pat-age').value.trim();
      target.patient.sex = $('m-pat-sex').value;
      target.patient.tutorName = $('m-pat-tutor').value.trim();
      target.patient.procedure = $('m-pat-proc').value.trim();
      target.patient.clinicName = $('m-pat-clinic').value.trim();
      target.patient.veterinarian = $('m-pat-vet').value.trim();

      if (!isEdit && AV.DB && AV.DB.SPECIES_RANGES[newSpecies] && AV.DB.SPECIES_RANGES[newSpecies].defaultFluidRate) {
        target.fluids.rateMlKgH = AV.DB.SPECIES_RANGES[newSpecies].defaultFluidRate;
      }

      recalculateProtocolVolumes(target);
      AV.Storage.saveCase(target);
      AV.Storage.setActiveCaseId(target.id);
      closeModal();
      saveAndRefresh(target);
      showToast(isEdit ? 'Dados atualizados!' : 'Paciente cadastrado!', 'success');
    };
  }

  function openAddDrugModal(phaseKey, existingItem) {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    var weightKg = Number(activeCase.patient && activeCase.patient.weightKg) || 0;
    var species = (activeCase.patient && activeCase.patient.species) || 'canino';
    var allDrugs = AV.Storage.getAllDrugs();
    var phaseDrugs = allDrugs.filter(function (d) { return d.category === phaseKey; });
    var otherDrugs = allDrugs.filter(function (d) { return d.category !== phaseKey; });

    var phaseLabels = {
      mpa: 'MPA (Medicação Pré-Anestésica)',
      inducao: 'Indução & Co-Indução',
      infusao: 'Infusão Contínua (CRI / TIVA)',
      manutencao: 'Manutenção / Bloqueios / Resgate'
    };

    var isEdit = Boolean(existingItem);
    var isInfusion = phaseKey === 'infusao';

    var optionsHtml = '<option value="__custom__">-- Digitar fármaco manual --</option>';
    if (phaseDrugs.length) {
      optionsHtml += '<optgroup label="Recomendados para esta fase">';
      for (var i = 0; i < phaseDrugs.length; i++) {
        optionsHtml += '<option value="' + esc(phaseDrugs[i].id) + '">' + esc(phaseDrugs[i].name) + ' (' + (phaseDrugs[i].concentrationMgMl ? phaseDrugs[i].concentrationMgMl + ' mg/mL' : phaseDrugs[i].defaultUnit) + ')</option>';
      }
      optionsHtml += '</optgroup>';
    }
    if (otherDrugs.length) {
      optionsHtml += '<optgroup label="Outros fármacos da farmácia">';
      for (var j = 0; j < otherDrugs.length; j++) {
        optionsHtml += '<option value="' + esc(otherDrugs[j].id) + '">' + esc(otherDrugs[j].name) + '</option>';
      }
      optionsHtml += '</optgroup>';
    }

    var body =
      '<div class="form-group">' +
        '<label class="form-label">Selecionar da Base (' + esc(phaseLabels[phaseKey] || phaseKey) + ')</label>' +
        '<select class="form-select" id="m-drug-select">' + optionsHtml + '</select>' +
      '</div>' +
      '<div class="alert-banner alert-banner-warning" id="m-drug-range-card" style="display:none;flex-direction:column;gap:3px;margin-bottom:12px;">' +
        '<strong style="font-size:0.8rem;">Faixa de uso (suas anotações):</strong>' +
        '<span id="m-drug-range-hint" style="font-size:0.78rem;"></span>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Nome do Fármaco *</label><input type="text" class="form-control" id="m-drug-name" value="' + esc(existingItem ? existingItem.name : '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">Concentração (mg/mL)</label><input type="number" step="0.001" min="0" class="form-control" id="m-drug-conc" value="' + esc(existingItem && existingItem.concentrationMgMl != null ? existingItem.concentrationMgMl : '') + '" placeholder="Ex: 10 ou 0.05 (50 mcg/mL)" /></div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label">Dose *</label><input type="number" step="0.001" min="0" class="form-control" id="m-drug-dose" value="' + esc(existingItem ? existingItem.dose : '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">Unidade (mg/mcg)</label>' +
          '<select class="form-select" id="m-drug-unit">' +
            '<option value="mg/kg">mg/kg</option>' +
            '<option value="mcg/kg">mcg/kg</option>' +
            '<option value="mL/kg">mL/kg</option>' +
            '<option value="mcg/kg/h">mcg/kg/h</option>' +
            '<option value="mcg/kg/min">mcg/kg/min</option>' +
            '<option value="mg/kg/h">mg/kg/h</option>' +
            '<option value="mg/kg/min">mg/kg/min</option>' +
            '<option value="mL/kg/h">mL/kg/h</option>' +
            '<option value="%">% (Inalatório)</option>' +
            '<option value="L/min">L/min (Fluxo O₂)</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Via</label><input type="text" class="form-control" id="m-drug-route" value="' + esc(existingItem ? existingItem.route : (isInfusion ? 'IV Contínua' : 'IM')) + '" placeholder="IM, IV, SC..." /></div>' +
      '</div>' +
      '<div class="chip-group" id="m-quick-unit-chips" style="margin-bottom:12px;">' +
        '<button type="button" class="chip" data-quick-unit="mg/kg" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mg/kg</button>' +
        '<button type="button" class="chip" data-quick-unit="mcg/kg" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mcg/kg</button>' +
        '<button type="button" class="chip" data-quick-unit="mL/kg" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mL/kg</button>' +
        '<button type="button" class="chip" data-quick-unit="mcg/kg/h" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mcg/kg/h</button>' +
        '<button type="button" class="chip" data-quick-unit="mcg/kg/min" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mcg/kg/min</button>' +
        '<button type="button" class="chip" data-quick-unit="mg/kg/h" style="min-height:30px;padding:3px 10px;font-size:0.75rem;">mg/kg/h</button>' +
      '</div>' +
      '<div class="alert-banner alert-banner-info" id="m-drug-calc-preview" style="margin-bottom:12px;">Preencha dose e concentração para calcular para ' + esc(weightKg) + ' kg.</div>' +
      '<div class="card card-compact" id="m-cri-bag-box" style="display:' + (isInfusion ? 'block' : 'none') + ';margin-bottom:10px;background:var(--bg-subtle);">' +
        '<div class="form-label" style="margin-bottom:6px;">Bomba de Seringa / Diluição</div>' +
        '<div class="chip-group" id="m-syringe-chips" style="margin-bottom:8px;">' +
          '<button type="button" class="chip" data-syringe-vol="0" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">Puro</button>' +
          '<button type="button" class="chip" data-syringe-vol="5" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">Seringa 5 mL</button>' +
          '<button type="button" class="chip" data-syringe-vol="10" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">10 mL</button>' +
          '<button type="button" class="chip" data-syringe-vol="20" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">20 mL</button>' +
          '<button type="button" class="chip" data-syringe-vol="50" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">50 mL</button>' +
          '<button type="button" class="chip" data-syringe-vol="500" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">Bolsa 500 mL</button>' +
        '</div>' +
        '<div class="input-row">' +
          '<div class="form-group"><label class="form-label">Seringa / Bolsa (mL)</label><input type="number" step="1" min="0" class="form-control" id="m-bag-vol" value="' + esc(existingItem && existingItem.bagVolumeMl ? existingItem.bagVolumeMl : '') + '" placeholder="5, 10, 20 ou 500" /></div>' +
          '<div class="form-group"><label class="form-label">Vazão da Bomba (mL/h)</label><input type="number" step="0.5" min="0" class="form-control" id="m-bag-flow" value="' + esc(existingItem && existingItem.targetFlowMlH ? existingItem.targetFlowMlH : '') + '" placeholder="Ex: 5 ou 10" /></div>' +
        '</div>' +
        '<div class="form-hint" id="m-bag-preview"></div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Horário Aplicação</label><input type="text" class="form-control" id="m-drug-time" value="' + esc(existingItem && existingItem.time ? existingItem.time : nowHHMM()) + '" placeholder="HH:MM" /></div>' +
        '<div class="form-group"><label class="form-label">Observações</label><input type="text" class="form-control" id="m-drug-notes" value="' + esc(existingItem ? (existingItem.notes || '') : '') + '" placeholder="Observações clínicas..." /></div>' +
      '</div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-drug-btn">' + (isEdit ? 'Atualizar Fármaco' : 'Adicionar ao Protocolo') + '</button>';

    openModal((isEdit ? 'Editar ' : 'Adicionar ') + (phaseLabels[phaseKey] || 'Fármaco'), body, footer);

    var selEl = $('m-drug-select');
    var nameEl = $('m-drug-name');
    var concEl = $('m-drug-conc');
    var doseEl = $('m-drug-dose');
    var unitEl = $('m-drug-unit');
    var routeEl = $('m-drug-route');
    var notesEl = $('m-drug-notes');
    var bagVolEl = $('m-bag-vol');
    var bagFlowEl = $('m-bag-flow');
    var rangeCardEl = $('m-drug-range-card');
    var rangeHintEl = $('m-drug-range-hint');
    var calcPreviewEl = $('m-drug-calc-preview');
    var bagBoxEl = $('m-cri-bag-box');
    var bagPreviewEl = $('m-bag-preview');
    var currentRangeText = existingItem ? (existingItem.doseRangeText || '') : '';

    function syncUnitChips() {
      var chips = document.querySelectorAll('#m-quick-unit-chips [data-quick-unit]');
      for (var c = 0; c < chips.length; c++) {
        chips[c].classList.toggle('active', chips[c].getAttribute('data-quick-unit') === unitEl.value);
      }
    }

    function updatePreview() {
      syncUnitChips();
      var dose = parseFloat(doseEl.value) || 0;
      var conc = parseFloat(concEl.value) || 0;
      var unit = unitEl.value;
      var infMode = /\/h$|\/min$/i.test(unit);
      bagBoxEl.style.display = (isInfusion || infMode) ? 'block' : 'none';

      if (!AV.Calc || weightKg <= 0 || dose <= 0) {
        calcPreviewEl.innerHTML = 'Informe a dose e o peso do paciente (' + esc(weightKg) + ' kg) para calcular.';
        return;
      }

      if (unit === '%' || unit === 'L/min') {
        calcPreviewEl.innerHTML = 'Ajuste de manutenção: <strong>' + esc(dose) + ' ' + esc(unit) + '</strong>';
        return;
      }

      if (infMode) {
        var inf = AV.Calc.calcInfusionRate(weightKg, dose, unit, conc);
        calcPreviewEl.innerHTML = 'Infusão pura (sem diluir): <strong>' + AV.Calc.formatVolume(inf.rateMlH) + ' mL/h</strong> (' + AV.Calc.formatVolume(inf.mgPerHour) + ' mg/h) para ' + esc(weightKg) + ' kg.';
        var bVol = parseFloat(bagVolEl.value) || 0;
        var bFlow = parseFloat(bagFlowEl.value) || 0;
        if (bVol > 0 && bFlow > 0 && conc > 0) {
          var dil = AV.Calc.calcBagDilution(weightKg, dose, unit, conc, bVol, bFlow);
          bagPreviewEl.innerHTML = 'Aspirar <strong>' + AV.Calc.formatVolume(dil.addDrugMl) + ' mL</strong> do fármaco + <strong>' + AV.Calc.formatVolume(dil.diluentMl) + ' mL</strong> SF 0,9% (dura <strong>' + dil.durationHours + 'h</strong>).' + (dil.exceedsBag ? ' ⚠ Volume excede a seringa!' : '');
        } else if (bVol > 0) {
          bagPreviewEl.innerHTML = 'Informe a vazão da bomba (mL/h), ex: ' + (bVol <= 20 ? '5 ou 10' : '10 ou 90') + ' mL/h.';
        } else {
          bagPreviewEl.innerHTML = 'Sem diluição: programe direto <strong>' + AV.Calc.formatVolume(inf.rateMlH) + ' mL/h</strong> na bomba.';
        }
      } else {
        var bol = AV.Calc.calcBolus(weightKg, dose, unit, conc);
        calcPreviewEl.innerHTML = 'Volume a aspirar: <strong>' + AV.Calc.formatVolume(bol.volumeMl) + ' mL</strong> (Dose total: ' + AV.Calc.formatVolume(bol.totalMg) + ' mg) para ' + esc(weightKg) + ' kg.';
      }
    }

    function applyDrugPreset(drugId) {
      var found = null;
      for (var k = 0; k < allDrugs.length; k++) {
        if (allDrugs[k].id === drugId) {
          found = allDrugs[k];
          break;
        }
      }
      if (!found) {
        rangeCardEl.style.display = 'none';
        currentRangeText = '';
        return;
      }
      nameEl.value = found.name;
      concEl.value = found.concentrationMgMl || '';
      var defDose = (species === 'felino' && found.defaultDoseFeline != null) ? found.defaultDoseFeline : found.defaultDoseCanine;
      doseEl.value = defDose != null ? defDose : '';
      unitEl.value = found.defaultUnit || 'mg/kg';
      routeEl.value = found.defaultRoute || '';
      currentRangeText = found.doseRangeText || '';
      if (!isEdit && found.notes) notesEl.value = found.notes;
      rangeHintEl.innerHTML = esc(found.doseRangeText || '--') + (found.notes ? ('<br><span style="opacity:0.9;">' + esc(found.notes) + '</span>') : '');
      rangeCardEl.style.display = 'flex';
      updatePreview();
    }

    if (isEdit) {
      selEl.value = existingItem.drugId || '__custom__';
      unitEl.value = existingItem.unit || 'mg/kg';
      if (currentRangeText) {
        rangeHintEl.textContent = currentRangeText;
        rangeCardEl.style.display = 'flex';
      }
      updatePreview();
    } else if (phaseDrugs.length > 0) {
      selEl.value = phaseDrugs[0].id;
      applyDrugPreset(phaseDrugs[0].id);
    }

    selEl.onchange = function () {
      if (selEl.value !== '__custom__') {
        applyDrugPreset(selEl.value);
      } else {
        rangeCardEl.style.display = 'none';
        currentRangeText = '';
      }
    };

    $('m-quick-unit-chips').addEventListener('click', function (evt) {
      var chip = evt.target.closest('[data-quick-unit]');
      if (!chip) return;
      unitEl.value = chip.getAttribute('data-quick-unit');
      updatePreview();
    });

    $('m-syringe-chips').addEventListener('click', function (evt) {
      var chip = evt.target.closest('[data-syringe-vol]');
      if (!chip) return;
      var v = parseFloat(chip.getAttribute('data-syringe-vol')) || 0;
      bagVolEl.value = v > 0 ? v : '';
      if (v > 0 && !bagFlowEl.value) {
        bagFlowEl.value = v === 5 ? 2.5 : (v === 10 ? 5 : (v === 20 ? 10 : 10));
      }
      if (v === 0) bagFlowEl.value = '';
      updatePreview();
    });

    [concEl, doseEl, unitEl, bagVolEl, bagFlowEl].forEach(function (el) {
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });

    $('m-cancel-btn').onclick = closeModal;
    $('m-save-drug-btn').onclick = function () {
      var dName = nameEl.value.trim();
      var dose = parseFloat(doseEl.value);
      var conc = parseFloat(concEl.value) || 0;
      var unit = unitEl.value;
      if (!dName || isNaN(dose) || dose < 0) {
        showToast('Informe o nome do fármaco e uma dose válida.', 'warning');
        return;
      }

      var entry = {
        id: existingItem ? existingItem.id : ('item_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
        drugId: selEl.value !== '__custom__' ? selEl.value : '',
        name: dName,
        dose: dose,
        unit: unit,
        concentrationMgMl: conc,
        doseRangeText: currentRangeText,
        route: routeEl.value.trim(),
        time: $('m-drug-time').value.trim() || nowHHMM(),
        notes: notesEl.value.trim()
      };

      computeEntryAmounts(entry, weightKg);

      if (/\/h$|\/min$/i.test(unit) || isInfusion) {
        var bVol = parseFloat(bagVolEl.value) || 0;
        var bFlow = parseFloat(bagFlowEl.value) || 0;
        if (bVol > 0 && bFlow > 0 && conc > 0 && AV.Calc) {
          var dil = AV.Calc.calcBagDilution(weightKg, dose, unit, conc, bVol, bFlow);
          entry.bagVolumeMl = bVol;
          entry.targetFlowMlH = bFlow;
          entry.basePrepDose = dose;
          entry.basePrepFlowMlH = bFlow;
          entry.addDrugMl = dil.addDrugMl;
          entry.diluentMl = dil.diluentMl;
        }
      }

      if (!activeCase.protocol) activeCase.protocol = { mpa: [], inducao: [], infusao: [], manutencao: [] };
      if (!Array.isArray(activeCase.protocol[phaseKey])) activeCase.protocol[phaseKey] = [];

      if (isEdit) {
        var list = activeCase.protocol[phaseKey];
        for (var idx = 0; idx < list.length; idx++) {
          if (list[idx].id === existingItem.id) {
            list[idx] = entry;
            break;
          }
        }
      } else {
        activeCase.protocol[phaseKey].push(entry);
      }

      closeModal();
      saveAndRefresh(activeCase);
      showToast(isEdit ? 'Fármaco atualizado!' : 'Fármaco adicionado ao protocolo!', 'success');
    };
  }

  // =========================================================================
  // NOVO: Montador Especial de FLK & Bomba de Seringa (5 / 10 / 20 mL)
  // =========================================================================
  function openFlkBuilderModal() {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    var weightKg = Number(activeCase.patient && activeCase.patient.weightKg) || 0;
    if (weightKg <= 0) {
      showToast('Defina o peso do paciente primeiro.', 'warning');
      return;
    }

    var body =
      '<div class="alert-banner alert-banner-info" style="margin-bottom:12px;">' +
        '<span>Paciente: <strong>' + esc(activeCase.patient.name || 'Paciente') + ' (' + esc(weightKg) + ' kg)</strong> — Monte os 3 fármacos na mesma seringa ou deixe o <strong>Fentanil em bomba separada</strong> para ajuste fino transoperatório.</span>' +
      '</div>' +
      '<div class="form-group">' +
        '<label class="form-label">Modo de Preparo na Bomba</label>' +
        '<div class="chip-group" id="flk-mode-chips">' +
          '<button type="button" class="chip active" data-flk-mode="split">LK na Seringa + Fentanil Separado</button>' +
          '<button type="button" class="chip" data-flk-mode="combined">FLK (3 juntos na mesma seringa)</button>' +
        '</div>' +
      '</div>' +
      '<div class="form-group">' +
        '<label class="form-label">Seringa da Bomba (LK / FLK)</label>' +
        '<div class="chip-group" id="flk-syringe-chips">' +
          '<button type="button" class="chip" data-flk-syr="5">5 mL</button>' +
          '<button type="button" class="chip active" data-flk-syr="10">10 mL</button>' +
          '<button type="button" class="chip" data-flk-syr="20">20 mL</button>' +
          '<button type="button" class="chip" data-flk-syr="50">50 mL</button>' +
        '</div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Vazão da Bomba (mL/h)</label><input type="number" step="0.5" min="0.5" class="form-control" id="flk-pump-rate" value="5" /></div>' +
        '<div class="form-group"><label class="form-label">Ou Duração Desejada</label>' +
          '<div class="chip-group" id="flk-dur-chips">' +
            '<button type="button" class="chip" data-flk-dur="1" style="min-height:36px;padding:4px 10px;font-size:0.75rem;">1h</button>' +
            '<button type="button" class="chip active" data-flk-dur="2" style="min-height:36px;padding:4px 10px;font-size:0.75rem;">2h</button>' +
            '<button type="button" class="chip" data-flk-dur="4" style="min-height:36px;padding:4px 10px;font-size:0.75rem;">4h</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card card-compact" style="background:var(--bg-subtle);margin-bottom:10px;">' +
        '<div class="form-label" style="margin-bottom:6px;">1. Fentanil (Faixa FLK: 7,5 mcg/kg/h | Resgate: 5–30)</div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">Dose</label><input type="number" step="0.5" class="form-control" id="flk-f-dose" value="7.5" /></div>' +
          '<div class="form-group"><label class="form-label">Unidade</label><select class="form-select" id="flk-f-unit"><option value="mcg/kg/h" selected>mcg/kg/h</option><option value="mcg/kg/min">mcg/kg/min</option></select></div>' +
          '<div class="form-group"><label class="form-label">Conc (mg/mL)</label><input type="number" step="0.01" class="form-control" id="flk-f-conc" value="0.05" /></div>' +
        '</div>' +
        '<div id="flk-f-split-box" style="margin-top:8px;">' +
          '<label class="form-label">Bomba 2 (Fentanil Separado): Seringa</label>' +
          '<div class="chip-group" id="flk-f-syr-chips">' +
            '<button type="button" class="chip active" data-fsyr="0" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">Puro (50 mcg/mL)</button>' +
            '<button type="button" class="chip" data-fsyr="5" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">5 mL</button>' +
            '<button type="button" class="chip" data-fsyr="10" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">10 mL</button>' +
            '<button type="button" class="chip" data-fsyr="20" style="min-height:30px;padding:3px 10px;font-size:0.74rem;">20 mL</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card card-compact" style="background:var(--bg-subtle);margin-bottom:10px;">' +
        '<div class="form-label" style="margin-bottom:6px;">2. Lidocaína 2% s/v (Faixa: 25–50 mcg/kg/min | FLK: 25)</div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">Dose</label><input type="number" step="1" class="form-control" id="flk-l-dose" value="25" /></div>' +
          '<div class="form-group"><label class="form-label">Unidade</label><select class="form-select" id="flk-l-unit"><option value="mcg/kg/min" selected>mcg/kg/min</option><option value="mg/kg/h">mg/kg/h</option></select></div>' +
          '<div class="form-group"><label class="form-label">Conc (mg/mL)</label><input type="number" step="1" class="form-control" id="flk-l-conc" value="20" /></div>' +
        '</div>' +
      '</div>' +
      '<div class="card card-compact" style="background:var(--bg-subtle);margin-bottom:10px;">' +
        '<div class="form-label" style="margin-bottom:6px;">3. Cetamina (Faixa FLK: 0,5 mg/kg/h | Sozinha: 20 mcg/kg/min)</div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">Dose</label><input type="number" step="0.1" class="form-control" id="flk-k-dose" value="0.5" /></div>' +
          '<div class="form-group"><label class="form-label">Unidade</label><select class="form-select" id="flk-k-unit"><option value="mg/kg/h" selected>mg/kg/h</option><option value="mcg/kg/min">mcg/kg/min</option></select></div>' +
          '<div class="form-group"><label class="form-label">Conc (mg/mL)</label><input type="number" step="1" class="form-control" id="flk-k-conc" value="100" /></div>' +
        '</div>' +
      '</div>' +
      '<div class="alert-banner alert-banner-warning" id="flk-result-box" style="flex-direction:column;gap:4px;"></div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="flk-save-btn">Adicionar ao Protocolo</button>';

    openModal('Montar FLK & Bomba de Seringa', body, footer);

    var mode = 'split';
    var syrVol = 10;
    var fentSyrVol = 0; // 0 = puro 50 mcg/mL

    function computeAndShow() {
      var pumpRate = parseFloat($('flk-pump-rate').value) || 0;
      var fDrug = { id: 'fentanil_cri', name: 'Fentanil', dose: parseFloat($('flk-f-dose').value) || 0, unit: $('flk-f-unit').value, concentrationMgMl: parseFloat($('flk-f-conc').value) || 0.05 };
      var lDrug = { id: 'lidocaina_cri', name: 'Lidocaína 2%', dose: parseFloat($('flk-l-dose').value) || 0, unit: $('flk-l-unit').value, concentrationMgMl: parseFloat($('flk-l-conc').value) || 20 };
      var kDrug = { id: 'cetamina_cri', name: 'Cetamina', dose: parseFloat($('flk-k-dose').value) || 0, unit: $('flk-k-unit').value, concentrationMgMl: parseFloat($('flk-k-conc').value) || 100 };

      $('flk-f-split-box').style.display = mode === 'split' ? 'block' : 'none';

      var mixList = mode === 'combined' ? [fDrug, lDrug, kDrug] : [lDrug, kDrug];
      var mix = AV.Calc.calcSyringePumpMix(weightKg, syrVol, pumpRate, mixList);

      var html = '<strong>Programação da Bomba (' + (mode === 'combined' ? 'FLK Seringa ' : 'LK Seringa ') + syrVol + ' mL • Dura ' + mix.durationHours + 'h):</strong>';
      for (var i = 0; i < mix.items.length; i++) {
        var it = mix.items[i];
        html += '<span style="font-size:0.8rem;">• Aspirar <strong>' + AV.Calc.formatVolume(it.addDrugMl) + ' mL</strong> de ' + esc(it.name) + ' (' + it.dose + ' ' + it.unit + ')</span>';
      }
      html += '<span style="font-size:0.8rem;">• Completar com <strong>' + AV.Calc.formatVolume(mix.diluentMl) + ' mL</strong> de SF 0,9% → Programar Bomba em <strong>' + AV.Calc.formatVolume(pumpRate) + ' mL/h</strong></span>';
      if (mix.exceedsSyringe) {
        html += '<span style="color:#B91C1C;font-weight:700;font-size:0.8rem;">⚠ Os fármacos excedem ' + syrVol + ' mL! Escolha seringa maior (20/50 mL) ou aumente a vazão.</span>';
      }

      if (mode === 'split') {
        var fInf = AV.Calc.calcInfusionRate(weightKg, fDrug.dose, fDrug.unit, fDrug.concentrationMgMl);
        if (fentSyrVol > 0) {
          var fPumpRate = Math.max(1, Math.round((fentSyrVol / mix.durationHours) * 2) / 2);
          var fMix = AV.Calc.calcSyringePumpMix(weightKg, fentSyrVol, fPumpRate, [fDrug]);
          html += '<strong style="margin-top:6px;">Bomba 2 — Fentanil Separado (Seringa ' + fentSyrVol + ' mL):</strong>';
          html += '<span style="font-size:0.8rem;">• Aspirar <strong>' + AV.Calc.formatVolume(fMix.items[0].addDrugMl) + ' mL</strong> Fentanil + <strong>' + AV.Calc.formatVolume(fMix.diluentMl) + ' mL</strong> SF 0,9% → Programar Bomba 2 em <strong>' + AV.Calc.formatVolume(fPumpRate) + ' mL/h</strong></span>';
        } else {
          html += '<strong style="margin-top:6px;">Bomba 2 — Fentanil Puro (50 mcg/mL):</strong>';
          html += '<span style="font-size:0.8rem;">• Programar Bomba 2 em <strong>' + AV.Calc.formatVolume(fInf.rateMlH) + ' mL/h</strong> (' + AV.Calc.formatVolume(fInf.mgPerHour) + ' mg/h)</span>';
        }
      }

      $('flk-result-box').innerHTML = html;
    }

    $('flk-mode-chips').addEventListener('click', function (evt) {
      var btn = evt.target.closest('[data-flk-mode]');
      if (!btn) return;
      mode = btn.getAttribute('data-flk-mode');
      var all = $('flk-mode-chips').querySelectorAll('[data-flk-mode]');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === btn);
      computeAndShow();
    });

    $('flk-syringe-chips').addEventListener('click', function (evt) {
      var btn = evt.target.closest('[data-flk-syr]');
      if (!btn) return;
      syrVol = parseFloat(btn.getAttribute('data-flk-syr')) || 10;
      var all = $('flk-syringe-chips').querySelectorAll('[data-flk-syr]');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === btn);
      computeAndShow();
    });

    $('flk-dur-chips').addEventListener('click', function (evt) {
      var btn = evt.target.closest('[data-flk-dur]');
      if (!btn) return;
      var dur = parseFloat(btn.getAttribute('data-flk-dur')) || 2;
      var all = $('flk-dur-chips').querySelectorAll('[data-flk-dur]');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === btn);
      $('flk-pump-rate').value = Math.round((syrVol / dur) * 10) / 10;
      computeAndShow();
    });

    $('flk-f-syr-chips').addEventListener('click', function (evt) {
      var btn = evt.target.closest('[data-fsyr]');
      if (!btn) return;
      fentSyrVol = parseFloat(btn.getAttribute('data-fsyr')) || 0;
      var all = $('flk-f-syr-chips').querySelectorAll('[data-fsyr]');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === btn);
      computeAndShow();
    });

    ['flk-pump-rate', 'flk-f-dose', 'flk-f-unit', 'flk-f-conc', 'flk-l-dose', 'flk-l-unit', 'flk-l-conc', 'flk-k-dose', 'flk-k-unit', 'flk-k-conc'].forEach(function (id) {
      $(id).addEventListener('input', computeAndShow);
      $(id).addEventListener('change', computeAndShow);
    });

    computeAndShow();

    $('m-cancel-btn').onclick = closeModal;
    $('flk-save-btn').onclick = function () {
      var pumpRate = parseFloat($('flk-pump-rate').value) || 5;
      var fDrug = { id: 'fentanil_cri', name: 'Fentanil', dose: parseFloat($('flk-f-dose').value) || 0, unit: $('flk-f-unit').value, concentrationMgMl: parseFloat($('flk-f-conc').value) || 0.05 };
      var lDrug = { id: 'lidocaina_cri', name: 'Lidocaína 2%', dose: parseFloat($('flk-l-dose').value) || 0, unit: $('flk-l-unit').value, concentrationMgMl: parseFloat($('flk-l-conc').value) || 20 };
      var kDrug = { id: 'cetamina_cri', name: 'Cetamina', dose: parseFloat($('flk-k-dose').value) || 0, unit: $('flk-k-unit').value, concentrationMgMl: parseFloat($('flk-k-conc').value) || 100 };

      if (!activeCase.protocol) activeCase.protocol = { mpa: [], inducao: [], infusao: [], manutencao: [] };
      if (!Array.isArray(activeCase.protocol.infusao)) activeCase.protocol.infusao = [];

      var mixList = mode === 'combined' ? [fDrug, lDrug, kDrug] : [lDrug, kDrug];
      var mix = AV.Calc.calcSyringePumpMix(weightKg, syrVol, pumpRate, mixList);

      for (var i = 0; i < mix.items.length; i++) {
        var it = mix.items[i];
        activeCase.protocol.infusao.push({
          id: 'item_' + Date.now().toString(36) + '_' + i,
          drugId: it.id,
          name: it.name + (mode === 'combined' ? ' (Seringa FLK)' : ' (Seringa LK)'),
          dose: it.dose,
          unit: it.unit,
          concentrationMgMl: it.concentrationMgMl,
          mgPerHour: it.mgPerHour,
          rateMlH: it.pureRateMlH,
          bagVolumeMl: syrVol,
          targetFlowMlH: pumpRate,
          basePrepDose: it.dose,
          basePrepFlowMlH: pumpRate,
          addDrugMl: it.addDrugMl,
          diluentMl: mix.diluentMl,
          route: 'IV Bomba Seringa ' + syrVol + ' mL',
          time: nowHHMM(),
          notes: 'Seringa ' + syrVol + ' mL (' + mix.durationHours + 'h) • completar com ' + AV.Calc.formatVolume(mix.diluentMl) + ' mL SF 0,9%'
        });
      }

      if (mode === 'split') {
        var fInf = AV.Calc.calcInfusionRate(weightKg, fDrug.dose, fDrug.unit, fDrug.concentrationMgMl);
        var fEntry = {
          id: 'item_' + Date.now().toString(36) + '_fent',
          drugId: 'fentanil_cri',
          name: 'Fentanil (Bomba Separada)',
          dose: fDrug.dose,
          unit: fDrug.unit,
          concentrationMgMl: fDrug.concentrationMgMl,
          doseRangeText: '5 – 30 mcg/kg/h (FLK: 7,5 mcg/kg/h)',
          mgPerHour: fInf.mgPerHour,
          rateMlH: fInf.rateMlH,
          route: fentSyrVol > 0 ? ('IV Bomba Seringa ' + fentSyrVol + ' mL') : 'IV Bomba Separada (Puro)',
          time: nowHHMM(),
          notes: 'Em bomba separada para ajuste fino transoperatório'
        };
        if (fentSyrVol > 0) {
          var fPumpRate = Math.max(1, Math.round((fentSyrVol / mix.durationHours) * 2) / 2);
          var fMix = AV.Calc.calcSyringePumpMix(weightKg, fentSyrVol, fPumpRate, [fDrug]);
          fEntry.bagVolumeMl = fentSyrVol;
          fEntry.targetFlowMlH = fPumpRate;
          fEntry.basePrepDose = fDrug.dose;
          fEntry.basePrepFlowMlH = fPumpRate;
          fEntry.addDrugMl = fMix.items[0].addDrugMl;
          fEntry.diluentMl = fMix.diluentMl;
        }
        activeCase.protocol.infusao.push(fEntry);
      }

      closeModal();
      saveAndRefresh(activeCase);
      showToast(mode === 'combined' ? 'FLK na seringa adicionado!' : 'LK + Fentanil em bomba separada adicionados!', 'success');
    };
  }

  // =========================================================================
  // NOVO: Ajuste Fino de Infusão Direto no Monitor (Registra Evento + Gráfico)
  // =========================================================================
  function openAdjustInfusionModal(itemId) {
    var activeCase = getActiveCase();
    if (!activeCase || !activeCase.protocol || !Array.isArray(activeCase.protocol.infusao)) return;
    var item = activeCase.protocol.infusao.filter(function (x) { return x.id === itemId; })[0];
    if (!item) return;

    var weightKg = Number(activeCase.patient && activeCase.patient.weightKg) || 0;
    var oldDose = Number(item.dose) || 0;
    var currentRate = (item.targetFlowMlH != null && item.bagVolumeMl) ? item.targetFlowMlH : item.rateMlH;

    var body =
      '<div class="alert-banner alert-banner-info" style="margin-bottom:12px;">' +
        '<span><strong>' + esc(item.name) + '</strong><br>Dose atual: <strong>' + esc(oldDose) + ' ' + esc(item.unit) + '</strong> • Bomba atual: <strong>' + esc(AV.Calc.formatVolume(currentRate)) + ' mL/h</strong></span>' +
      '</div>' +
      '<div class="form-group">' +
        '<label class="form-label">Nova Dose (' + esc(item.unit) + ')</label>' +
        '<input type="number" step="0.1" min="0" class="form-control" id="adj-new-dose" value="' + esc(oldDose) + '" />' +
      '</div>' +
      '<div class="chip-group" id="adj-step-chips" style="margin-bottom:12px;">' +
        '<button type="button" class="chip" data-adj-factor="0.8" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">-20%</button>' +
        '<button type="button" class="chip" data-adj-delta="-1" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">-1</button>' +
        '<button type="button" class="chip" data-adj-delta="1" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">+1</button>' +
        '<button type="button" class="chip" data-adj-delta="2.5" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">+2,5</button>' +
        '<button type="button" class="chip" data-adj-factor="1.2" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">+20%</button>' +
        '<button type="button" class="chip" data-adj-zero="1" style="min-height:32px;padding:4px 10px;font-size:0.75rem;">Pausar (0)</button>' +
      '</div>' +
      '<div class="alert-banner alert-banner-warning" id="adj-rate-preview"></div>' +
      '<div class="form-group"><label class="form-label">Motivo / Observação (vai para o relatório)</label><input type="text" class="form-control" id="adj-reason" placeholder="Ex: Resposta simpática à incisão, redução por bradicardia..." /></div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="adj-save-btn">Aplicar & Registrar Evento</button>';

    openModal('Ajuste Fino de Infusão', body, footer);

    var doseInput = $('adj-new-dose');
    var previewEl = $('adj-rate-preview');

    function updateAdjPreview() {
      var d = parseFloat(doseInput.value);
      if (isNaN(d) || d < 0) d = 0;
      var newRate = AV.Calc.calcAdjustedInfusionRate(weightKg, item, d);
      previewEl.innerHTML = 'Nova programação da bomba: <strong style="font-size:1.05rem;">' + AV.Calc.formatVolume(newRate) + ' mL/h</strong>' + (item.bagVolumeMl ? (' (seringa ' + item.bagVolumeMl + ' mL diluída)') : ' (fármaco puro)');
    }

    updateAdjPreview();
    doseInput.addEventListener('input', updateAdjPreview);

    $('adj-step-chips').addEventListener('click', function (evt) {
      var btn = evt.target.closest('button');
      if (!btn) return;
      var cur = parseFloat(doseInput.value) || 0;
      if (btn.getAttribute('data-adj-zero')) {
        doseInput.value = 0;
      } else if (btn.getAttribute('data-adj-factor')) {
        doseInput.value = AV.Calc.roundClinical(cur * parseFloat(btn.getAttribute('data-adj-factor')));
      } else if (btn.getAttribute('data-adj-delta')) {
        doseInput.value = Math.max(0, AV.Calc.roundClinical(cur + parseFloat(btn.getAttribute('data-adj-delta'))));
      }
      updateAdjPreview();
    });

    $('m-cancel-btn').onclick = closeModal;
    $('adj-save-btn').onclick = function () {
      var newDose = parseFloat(doseInput.value);
      if (isNaN(newDose) || newDose < 0) {
        showToast('Informe uma dose válida.', 'warning');
        return;
      }
      var newRate = AV.Calc.calcAdjustedInfusionRate(weightKg, item, newDose);

      // Preserva a base de diluição antes de alterar a dose atual
      if (item.bagVolumeMl && item.targetFlowMlH && item.basePrepDose == null) {
        item.basePrepDose = oldDose;
        item.basePrepFlowMlH = item.targetFlowMlH;
      }

      item.dose = newDose;
      if (item.bagVolumeMl && item.targetFlowMlH != null) {
        item.targetFlowMlH = newRate;
      } else {
        item.rateMlH = newRate;
      }
      if (AV.Calc) {
        var inf = AV.Calc.calcInfusionRate(weightKg, newDose, item.unit, item.concentrationMgMl);
        item.mgPerHour = inf.mgPerHour;
      }

      var eMin = activeCase.monitoringStartedAt
        ? Math.max(0, Math.round((Date.now() - new Date(activeCase.monitoringStartedAt).getTime()) / 60000))
        : (Array.isArray(activeCase.monitoring) && activeCase.monitoring.length ? (Number(activeCase.monitoring[activeCase.monitoring.length - 1].elapsedMin) || 0) : 0);

      var reason = $('adj-reason').value.trim();
      var desc = item.name + ': ' + oldDose + ' → ' + newDose + ' ' + item.unit + ' (Bomba: ' + AV.Calc.formatVolume(newRate) + ' mL/h)' + (reason ? (' — ' + reason) : '');

      if (!Array.isArray(activeCase.events)) activeCase.events = [];
      activeCase.events.push({
        id: 'evt_' + Date.now().toString(36),
        time: nowHHMM(),
        elapsedMin: eMin,
        type: 'ajuste_infusao',
        description: desc
      });

      closeModal();
      saveAndRefresh(activeCase);
      showToast('Infusão ajustada para ' + AV.Calc.formatVolume(newRate) + ' mL/h!', 'success');
    };
  }

  function computeEntryAmounts(entry, weightKg) {
    if (!AV.Calc || weightKg <= 0) return;
    var unit = entry.unit || 'mg/kg';
    if (unit === '%' || unit === 'L/min') {
      entry.totalMg = 0;
      entry.volumeMl = 0;
      return;
    }
    if (/\/h$|\/min$/i.test(unit)) {
      if (entry.bagVolumeMl && entry.basePrepFlowMlH && entry.basePrepDose != null) {
        entry.targetFlowMlH = AV.Calc.calcAdjustedInfusionRate(weightKg, entry, entry.dose);
      } else {
        var inf = AV.Calc.calcInfusionRate(weightKg, entry.dose, unit, entry.concentrationMgMl);
        entry.mgPerHour = inf.mgPerHour;
        entry.rateMlH = inf.rateMlH;
      }
    } else {
      var bol = AV.Calc.calcBolus(weightKg, entry.dose, unit, entry.concentrationMgMl);
      entry.totalMg = bol.totalMg;
      entry.volumeMl = bol.volumeMl;
    }
  }

  function recalculateProtocolVolumes(caseObj) {
    if (!caseObj || !caseObj.protocol) return;
    var w = Number(caseObj.patient && caseObj.patient.weightKg) || 0;
    ['mpa', 'inducao', 'infusao', 'manutencao'].forEach(function (ph) {
      var arr = caseObj.protocol[ph];
      if (Array.isArray(arr)) {
        for (var i = 0; i < arr.length; i++) {
          computeEntryAmounts(arr[i], w);
        }
      }
    });
    if (caseObj.fluids && AV.Calc && w > 0) {
      var fc = AV.Calc.calcFluidRate(w, caseObj.patient.species, caseObj.fluids.rateMlKgH);
      caseObj.fluids.rateMlH = fc.rateMlH;
    }
  }

  function openAddReadingModal() {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    var readings = Array.isArray(activeCase.monitoring) ? activeCase.monitoring : [];
    var prev = readings.length ? readings[readings.length - 1] : null;
    var bv = (activeCase.patient && activeCase.patient.baselineVitals) || {};

    var defaultMin = 0;
    if (activeCase.monitoringStartedAt) {
      defaultMin = Math.max(0, Math.round((Date.now() - new Date(activeCase.monitoringStartedAt).getTime()) / 60000));
    } else if (prev && prev.elapsedMin != null) {
      defaultMin = Number(prev.elapsedMin) + 5;
    }

    var defHr = prev && prev.hr != null ? prev.hr : (bv.hr || 90);
    var defRr = prev && prev.rr != null ? prev.rr : (bv.rr || 14);
    var defSbp = prev && prev.sbp != null ? prev.sbp : (bv.sbp || 115);
    var defMbp = prev && prev.mbp != null ? prev.mbp : (bv.mbp || 82);
    var defDbp = prev && prev.dbp != null ? prev.dbp : (bv.dbp || 65);
    var defSpo2 = prev && prev.spo2 != null ? prev.spo2 : (bv.spo2 || 98);
    var defEtco2 = prev && prev.etco2 != null ? prev.etco2 : 38;
    var defTemp = prev && prev.temp != null ? prev.temp : (bv.temp || 38.0);
    var defVap = prev && prev.vaporizerPct != null ? prev.vaporizerPct : 1.2;
    var defPlane = (prev && prev.plane) || 'Adequado';

    var body =
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Hora</label><input type="text" class="form-control" id="m-r-time" value="' + esc(nowHHMM()) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Minuto (T\')</label><input type="number" min="0" class="form-control" id="m-r-min" value="' + esc(defaultMin) + '" /></div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-hr);">FC (bpm)</label><input type="number" class="form-control" id="m-r-hr" value="' + esc(defHr) + '" /></div>' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-rr);">FR (mpm)</label><input type="number" class="form-control" id="m-r-rr" value="' + esc(defRr) + '" /></div>' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-spo2);">SpO₂ (%)</label><input type="number" max="100" class="form-control" id="m-r-spo2" value="' + esc(defSpo2) + '" /></div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-bp);">PAS (mmHg)</label><input type="number" class="form-control" id="m-r-sbp" value="' + esc(defSbp) + '" /></div>' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-bp);">PAM (mmHg)</label><input type="number" class="form-control" id="m-r-mbp" value="' + esc(defMbp) + '" /></div>' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-bp);">PAD (mmHg)</label><input type="number" class="form-control" id="m-r-dbp" value="' + esc(defDbp) + '" /></div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-etco2);">EtCO₂ (mmHg)</label><input type="number" class="form-control" id="m-r-etco2" value="' + esc(defEtco2) + '" /></div>' +
        '<div class="form-group"><label class="form-label" style="color:var(--vital-temp);">Temp (°C)</label><input type="number" step="0.1" class="form-control" id="m-r-temp" value="' + esc(defTemp) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Vaporizador (%)</label><input type="number" step="0.1" class="form-control" id="m-r-vap" value="' + esc(defVap) + '" /></div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Plano Anestésico</label>' +
          '<select class="form-select" id="m-r-plane">' +
            '<option value="Superficial"' + (defPlane === 'Superficial' ? ' selected' : '') + '>Superficial</option>' +
            '<option value="Adequado"' + (defPlane === 'Adequado' ? ' selected' : '') + '>Adequado (Guedel III-2)</option>' +
            '<option value="Profundo"' + (defPlane === 'Profundo' ? ' selected' : '') + '>Profundo</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Fluxo O₂ (L/min)</label><input type="number" step="0.1" class="form-control" id="m-r-o2" value="1.0" /></div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Observações deste ponto</label><input type="text" class="form-control" id="m-r-notes" placeholder="Ex: Reflexo palpebral ausente, globo rotacionado..." /></div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-reading-btn">Salvar Parâmetros</button>';

    openModal('Registrar Parâmetros Vitais', body, footer);

    var sbpEl = $('m-r-sbp');
    var dbpEl = $('m-r-dbp');
    var mbpEl = $('m-r-mbp');
    function autoCalcPam() {
      var s = parseFloat(sbpEl.value);
      var d = parseFloat(dbpEl.value);
      if (!isNaN(s) && !isNaN(d) && s > 0 && d > 0) {
        mbpEl.value = Math.round((s + 2 * d) / 3);
      }
    }
    sbpEl.addEventListener('change', autoCalcPam);
    dbpEl.addEventListener('change', autoCalcPam);

    $('m-cancel-btn').onclick = closeModal;
    $('m-save-reading-btn').onclick = function () {
      function numOrNull(id) {
        var v = $(id).value;
        if (v === '' || v == null) return null;
        var n = parseFloat(v);
        return isNaN(n) ? null : n;
      }

      if (!activeCase.monitoringStartedAt) {
        activeCase.monitoringStartedAt = new Date().toISOString();
        activeCase.status = 'em_cirurgia';
      }
      if (!Array.isArray(activeCase.monitoring)) activeCase.monitoring = [];

      activeCase.monitoring.push({
        id: 'mon_' + Date.now().toString(36),
        timestamp: new Date().toISOString(),
        time: $('m-r-time').value.trim() || nowHHMM(),
        elapsedMin: numOrNull('m-r-min') != null ? numOrNull('m-r-min') : 0,
        hr: numOrNull('m-r-hr'),
        rr: numOrNull('m-r-rr'),
        sbp: numOrNull('m-r-sbp'),
        mbp: numOrNull('m-r-mbp'),
        dbp: numOrNull('m-r-dbp'),
        spo2: numOrNull('m-r-spo2'),
        etco2: numOrNull('m-r-etco2'),
        temp: numOrNull('m-r-temp'),
        vaporizerPct: numOrNull('m-r-vap'),
        o2LMin: numOrNull('m-r-o2'),
        plane: $('m-r-plane').value,
        notes: $('m-r-notes').value.trim()
      });

      activeCase.monitoring.sort(function (a, b) {
        return (Number(a.elapsedMin) || 0) - (Number(b.elapsedMin) || 0);
      });

      closeModal();
      saveAndRefresh(activeCase);
      showToast('Parâmetros registrados no gráfico!', 'success');
    };
  }

  function openAddEventModal() {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    var defaultMin = 0;
    if (activeCase.monitoringStartedAt) {
      defaultMin = Math.max(0, Math.round((Date.now() - new Date(activeCase.monitoringStartedAt).getTime()) / 60000));
    }

    var body =
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Tipo de Evento</label>' +
          '<select class="form-select" id="m-ev-type">' +
            '<option value="mpa">MPA</option>' +
            '<option value="inducao">Indução</option>' +
            '<option value="intubacao">Intubação</option>' +
            '<option value="bloqueio">Bloqueio Locorregional</option>' +
            '<option value="incisao">Incisão Cirúrgica</option>' +
            '<option value="bolus">Bólus / Resgate</option>' +
            '<option value="ajuste_infusao">Ajuste de Infusão</option>' +
            '<option value="intercorrencia">Intercorrência</option>' +
            '<option value="fim_cirurgia">Fim da Cirurgia</option>' +
            '<option value="extubacao">Extubação</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Hora / Minuto</label>' +
          '<div class="input-row" style="margin-bottom:0;"><input type="text" class="form-control" id="m-ev-time" value="' + esc(nowHHMM()) + '" /><input type="number" min="0" class="form-control" id="m-ev-min" value="' + esc(defaultMin) + '" /></div>' +
        '</div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Descrição do Evento *</label><textarea class="form-textarea" id="m-ev-desc" placeholder="Ex: Reduzido Isoflurano para 1,0% e aumentado Fentanil para 12 mcg/kg/h..."></textarea></div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-ev-btn">Registrar Evento</button>';

    openModal('Novo Evento Cirúrgico', body, footer);
    $('m-cancel-btn').onclick = closeModal;
    $('m-save-ev-btn').onclick = function () {
      var desc = $('m-ev-desc').value.trim();
      if (!desc) {
        showToast('Descreva o evento.', 'warning');
        return;
      }
      if (!Array.isArray(activeCase.events)) activeCase.events = [];
      activeCase.events.push({
        id: 'evt_' + Date.now().toString(36),
        time: $('m-ev-time').value.trim() || nowHHMM(),
        elapsedMin: parseFloat($('m-ev-min').value) || 0,
        type: $('m-ev-type').value,
        description: desc
      });
      closeModal();
      saveAndRefresh(activeCase);
      showToast('Evento marcado no gráfico!', 'success');
    };
  }

  function openPharmacyDrugModal(existingDrug) {
    var isEdit = Boolean(existingDrug);
    var d = existingDrug || {};

    var body =
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Nome do Fármaco *</label><input type="text" class="form-control" id="m-ph-name" value="' + esc(d.name || '') + '" placeholder="Ex: Remifentanil" /></div>' +
        '<div class="form-group"><label class="form-label">Fase Padrão</label>' +
          '<select class="form-select" id="m-ph-cat">' +
            '<option value="mpa"' + (d.category === 'mpa' ? ' selected' : '') + '>MPA</option>' +
            '<option value="inducao"' + (d.category === 'inducao' ? ' selected' : '') + '>Indução</option>' +
            '<option value="infusao"' + (d.category === 'infusao' ? ' selected' : '') + '>Infusão Contínua (CRI)</option>' +
            '<option value="manutencao"' + (d.category === 'manutencao' ? ' selected' : '') + '>Manutenção / Bloqueio / Pós-Op</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div class="input-row-3">' +
        '<div class="form-group"><label class="form-label">Conc. (mg/mL)</label><input type="number" step="0.001" min="0" class="form-control" id="m-ph-conc" value="' + esc(d.concentrationMgMl != null ? d.concentrationMgMl : 10) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Dose Cão</label><input type="number" step="0.001" min="0" class="form-control" id="m-ph-dcan" value="' + esc(d.defaultDoseCanine != null ? d.defaultDoseCanine : 0.2) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Dose Gato</label><input type="number" step="0.001" min="0" class="form-control" id="m-ph-dfel" value="' + esc(d.defaultDoseFeline != null ? d.defaultDoseFeline : 0.2) + '" /></div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Unidade Padrão</label>' +
          '<select class="form-select" id="m-ph-unit">' +
            '<option value="mg/kg"' + ((d.defaultUnit || 'mg/kg') === 'mg/kg' ? ' selected' : '') + '>mg/kg</option>' +
            '<option value="mcg/kg"' + (d.defaultUnit === 'mcg/kg' ? ' selected' : '') + '>mcg/kg</option>' +
            '<option value="mL/kg"' + (d.defaultUnit === 'mL/kg' ? ' selected' : '') + '>mL/kg</option>' +
            '<option value="mcg/kg/min"' + (d.defaultUnit === 'mcg/kg/min' ? ' selected' : '') + '>mcg/kg/min</option>' +
            '<option value="mcg/kg/h"' + (d.defaultUnit === 'mcg/kg/h' ? ' selected' : '') + '>mcg/kg/h</option>' +
            '<option value="mg/kg/h"' + (d.defaultUnit === 'mg/kg/h' ? ' selected' : '') + '>mg/kg/h</option>' +
            '<option value="%"' + (d.defaultUnit === '%' ? ' selected' : '') + '>%</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Via Padrão</label><input type="text" class="form-control" id="m-ph-route" value="' + esc(d.defaultRoute || 'IV') + '" /></div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Faixa de Uso (Observação)</label><input type="text" class="form-control" id="m-ph-range" value="' + esc(d.doseRangeText || '') + '" placeholder="Ex: 0,2 - 0,5 mg/kg" /></div>' +
      '<div class="form-group"><label class="form-label">Notas Clínicas</label><input type="text" class="form-control" id="m-ph-notes" value="' + esc(d.notes || '') + '" placeholder="Observações de diluição/espécies..." /></div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-ph-btn">Salvar na Farmácia</button>';

    openModal(isEdit ? 'Editar Fármaco da Farmácia' : 'Novo Fármaco na Farmácia', body, footer);
    $('m-cancel-btn').onclick = closeModal;
    $('m-save-ph-btn').onclick = function () {
      var name = $('m-ph-name').value.trim();
      if (!name) {
        showToast('Informe o nome do fármaco.', 'warning');
        return;
      }
      AV.Storage.saveCustomDrug({
        id: isEdit ? d.id : undefined,
        name: name,
        category: $('m-ph-cat').value,
        concentrationMgMl: parseFloat($('m-ph-conc').value) || 0,
        defaultDoseCanine: parseFloat($('m-ph-dcan').value) || 0,
        defaultDoseFeline: parseFloat($('m-ph-dfel').value) || 0,
        defaultUnit: $('m-ph-unit').value,
        defaultRoute: $('m-ph-route').value.trim() || 'IV',
        doseRangeText: $('m-ph-range').value.trim() || 'Personalizado',
        notes: $('m-ph-notes').value.trim()
      });
      closeModal();
      renderCurrentTab();
      showToast('Farmácia atualizada!', 'success');
    };
  }

  function openSettingsModal() {
    var s = AV.Storage.getSettings();
    var body =
      '<div class="form-group"><label class="form-label">Nome do Serviço / Marca (Cabeçalho)</label><input type="text" class="form-control" id="m-set-brand" value="' + esc(s.brandName || 'AnestesioVolante') + '" /></div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Médico Vet. Anestesista</label><input type="text" class="form-control" id="m-set-name" value="' + esc(s.anesthetistName || '') + '" placeholder="Dr(a). Seu Nome" /></div>' +
        '<div class="form-group"><label class="form-label">CRMV</label><input type="text" class="form-control" id="m-set-crmv" value="' + esc(s.crmv || '') + '" placeholder="CRMV-SP 00000" /></div>' +
      '</div>' +
      '<div class="input-row">' +
        '<div class="form-group"><label class="form-label">Telefone / WhatsApp</label><input type="text" class="form-control" id="m-set-phone" value="' + esc(s.phone || '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">Fluidoterapia Padrão (mL/kg/h)</label><input type="number" step="0.5" class="form-control" id="m-set-fluid" value="' + esc(s.defaultFluidRate || 5) + '" /></div>' +
      '</div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="m-cancel-btn">Cancelar</button>' +
      '<button type="button" class="btn btn-primary" id="m-save-set-btn">Salvar Perfil</button>';

    openModal('Perfil do Anestesista Volante', body, footer);
    $('m-cancel-btn').onclick = closeModal;
    $('m-save-set-btn').onclick = function () {
      AV.Storage.saveSettings({
        brandName: $('m-set-brand').value.trim() || 'AnestesioVolante',
        anesthetistName: $('m-set-name').value.trim(),
        crmv: $('m-set-crmv').value.trim(),
        phone: $('m-set-phone').value.trim(),
        defaultFluidRate: parseFloat($('m-set-fluid').value) || 5
      });
      closeModal();
      updateHeaderAndOfflineStatus();
      renderCurrentTab();
      showToast('Perfil salvo com sucesso!', 'success');
    };
  }

  // =========================================================================
  // Exportação PDF & DOCX + Backup
  // =========================================================================

  function handleExportPDF() {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    if (!AV.ExportPDF) {
      showToast('Módulo ExportPDF não carregado.', 'error');
      return;
    }
    try {
      var settings = AV.Storage.getSettings();
      var chartImg = (AV.Monitor && AV.Monitor.exportChartImage)
        ? AV.Monitor.exportChartImage(activeCase, { width: 1200, height: 640, theme: 'light', yScaleMode: state.chartYScale, showValues: state.chartShowValues })
        : null;
      AV.ExportPDF.download(activeCase, settings, chartImg ? chartImg.jpegDataUrl : null);
      showToast('PDF gerado e baixado com sucesso!', 'success');
    } catch (err) {
      showToast('Erro ao gerar PDF: ' + err.message, 'error');
    }
  }

  function handleExportDOCX() {
    var activeCase = getActiveCase();
    if (!activeCase) return;
    if (!AV.ExportDOCX) {
      showToast('Módulo ExportDOCX não carregado.', 'error');
      return;
    }
    try {
      var settings = AV.Storage.getSettings();
      var chartImg = (AV.Monitor && AV.Monitor.exportChartImage)
        ? AV.Monitor.exportChartImage(activeCase, { width: 1200, height: 640, theme: 'light', yScaleMode: state.chartYScale, showValues: state.chartShowValues })
        : null;
      AV.ExportDOCX.download(activeCase, settings, chartImg ? chartImg.pngDataUrl : null)
        .then(function () {
          showToast('Word (.docx) gerado e baixado!', 'success');
        })
        .catch(function (err) {
          showToast('Erro ao gerar DOCX: ' + err.message, 'error');
        });
    } catch (err) {
      showToast('Erro ao gerar DOCX: ' + err.message, 'error');
    }
  }

  function downloadTextFile(content, filename, mime) {
    var blob = new Blob([content], { type: mime || 'application/json' });
    if (AV.downloadBlob) {
      AV.downloadBlob(blob, filename);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  // =========================================================================
  // Delegação Global de Eventos (Clicks & Inputs)
  // =========================================================================

  function bindEvents() {
    document.querySelector('.bottom-nav').addEventListener('click', function (evt) {
      var btn = evt.target.closest('.nav-item');
      if (!btn) return;
      var tab = btn.getAttribute('data-tab');
      if (tab) switchTab(tab);
    });

    $('btn-open-settings').addEventListener('click', openSettingsModal);
    $('modal-close-btn').addEventListener('click', closeModal);
    $('modal-backdrop').addEventListener('click', function (evt) {
      if (evt.target === $('modal-backdrop')) closeModal();
    });

    document.body.addEventListener('click', function (evt) {
      var el = evt.target.closest('[data-action]');
      if (!el) return;
      var action = el.getAttribute('data-action');
      var activeCase = getActiveCase();

      if (action === 'go-tab') {
        switchTab(el.getAttribute('data-tab'));
      } else if (action === 'new-patient') {
        openNewPatientModal(null);
      } else if (action === 'load-demo') {
        AV.Storage.createDemoCase();
        saveAndRefresh(null);
        showToast('Caso exemplo (Thor) carregado!', 'success');
      } else if (action === 'select-case') {
        if (evt.target.closest('button')) return;
        AV.Storage.setActiveCaseId(el.getAttribute('data-case-id'));
        saveAndRefresh(null);
      } else if (action === 'edit-case') {
        var cid = el.getAttribute('data-case-id');
        var found = AV.Storage.getCases().filter(function (c) { return c.id === cid; })[0];
        if (found) openNewPatientModal(found);
      } else if (action === 'dup-case') {
        AV.Storage.duplicateCase(el.getAttribute('data-case-id'));
        saveAndRefresh(null);
        showToast('Ficha duplicada!', 'info');
      } else if (action === 'del-case') {
        var delId = el.getAttribute('data-case-id');
        AV.Storage.deleteCase(delId);
        saveAndRefresh(null);
        showToast('Ficha removida.', 'info');
      } else if (action === 'quick-breed' && activeCase) {
        activeCase.patient.breed = el.getAttribute('data-breed');
        saveAndRefresh(activeCase);
      } else if (action === 'set-asa' && activeCase) {
        activeCase.patient.asaClass = el.getAttribute('data-asa');
        saveAndRefresh(activeCase);
      } else if (action === 'toggle-asa-e' && activeCase) {
        activeCase.patient.asaEmergency = !activeCase.patient.asaEmergency;
        saveAndRefresh(activeCase);
      } else if (action === 'toggle-comorb' && activeCase) {
        var cbId = el.getAttribute('data-comorb');
        if (!Array.isArray(activeCase.patient.comorbidities)) activeCase.patient.comorbidities = [];
        var idx = activeCase.patient.comorbidities.indexOf(cbId);
        if (idx >= 0) activeCase.patient.comorbidities.splice(idx, 1);
        else activeCase.patient.comorbidities.push(cbId);
        saveAndRefresh(activeCase);
      } else if (action === 'open-add-drug') {
        openAddDrugModal(el.getAttribute('data-phase'), null);
      } else if (action === 'open-flk-builder') {
        openFlkBuilderModal();
      } else if (action === 'open-adjust-infusion') {
        openAdjustInfusionModal(el.getAttribute('data-drug-item-id'));
      } else if (action === 'edit-proto-drug' && activeCase) {
        var ph = el.getAttribute('data-phase');
        var itemId = el.getAttribute('data-drug-item-id');
        var arr = (activeCase.protocol && activeCase.protocol[ph]) || [];
        var item = arr.filter(function (x) { return x.id === itemId; })[0];
        if (item) openAddDrugModal(ph, item);
      } else if (action === 'del-proto-drug' && activeCase) {
        var dPh = el.getAttribute('data-phase');
        var dId = el.getAttribute('data-drug-item-id');
        if (activeCase.protocol && Array.isArray(activeCase.protocol[dPh])) {
          activeCase.protocol[dPh] = activeCase.protocol[dPh].filter(function (x) { return x.id !== dId; });
          saveAndRefresh(activeCase);
          showToast('Fármaco removido do protocolo.', 'info');
        }
      } else if (action === 'recalc-protocol' && activeCase) {
        recalculateProtocolVolumes(activeCase);
        saveAndRefresh(activeCase);
        showToast('Volumes recalculados para o peso atual!', 'success');
      } else if (action === 'start-monitoring' && activeCase) {
        activeCase.monitoringStartedAt = new Date().toISOString();
        activeCase.monitoringEndedAt = null;
        activeCase.status = 'em_cirurgia';
        saveAndRefresh(activeCase);
        showToast('Monitoramento cirúrgico iniciado!', 'success');
      } else if (action === 'stop-monitoring' && activeCase) {
        activeCase.monitoringEndedAt = new Date().toISOString();
        activeCase.status = 'finalizado';
        saveAndRefresh(activeCase);
        showToast('Monitoramento finalizado!', 'info');
      } else if (action === 'open-add-reading') {
        openAddReadingModal();
      } else if (action === 'open-add-event') {
        openAddEventModal();
      } else if (action === 'quick-event' && activeCase) {
        var eType = el.getAttribute('data-evt-type');
        var eLbl = el.getAttribute('data-evt-label');
        var eMin = activeCase.monitoringStartedAt
          ? Math.max(0, Math.round((Date.now() - new Date(activeCase.monitoringStartedAt).getTime()) / 60000))
          : 0;
        if (!Array.isArray(activeCase.events)) activeCase.events = [];
        activeCase.events.push({
          id: 'evt_' + Date.now().toString(36),
          time: nowHHMM(),
          elapsedMin: eMin,
          type: eType,
          description: eLbl
        });
        saveAndRefresh(activeCase);
        showToast('Evento "' + eLbl + '" registrado!', 'success');
      } else if (action === 'del-reading' && activeCase) {
        var rId = el.getAttribute('data-reading-id');
        activeCase.monitoring = (activeCase.monitoring || []).filter(function (r) { return r.id !== rId; });
        saveAndRefresh(activeCase);
      } else if (action === 'del-event' && activeCase) {
        var evId = el.getAttribute('data-event-id');
        activeCase.events = (activeCase.events || []).filter(function (ev) { return ev.id !== evId; });
        saveAndRefresh(activeCase);
      } else if (action === 'toggle-series') {
        var sk = el.getAttribute('data-series');
        if (AV.Monitor) {
          var isOn = AV.Monitor.toggleSeries(sk);
          el.classList.toggle('active', isOn);
        }
      } else if (action === 'toggle-chart-scale') {
        state.chartYScale = state.chartYScale === 'auto' ? 'fixed220' : 'auto';
        el.textContent = state.chartYScale === 'fixed220' ? 'Escala: 0–220' : 'Escala: Auto (10/20)';
        if (AV.Monitor && AV.Monitor.setChartOptions) {
          AV.Monitor.setChartOptions({ yScaleMode: state.chartYScale });
        }
      } else if (action === 'cycle-chart-values') {
        state.chartShowValues = state.chartShowValues === 'latest' ? 'all' : (state.chartShowValues === 'all' ? 'none' : 'latest');
        el.textContent = state.chartShowValues === 'all' ? 'Números: Todos' : (state.chartShowValues === 'none' ? 'Números: Off' : 'Números: Último');
        if (AV.Monitor && AV.Monitor.setChartOptions) {
          AV.Monitor.setChartOptions({ showValues: state.chartShowValues });
        }
      } else if (action === 'toggle-chart-expand') {
        state.chartExpanded = !state.chartExpanded;
        var card = $('monitor-chart-card');
        if (card) card.classList.toggle('chart-expanded', state.chartExpanded);
        el.textContent = state.chartExpanded ? '✕ Reduzir' : '⛶ Expandir';
        if (AV.Monitor && AV.Monitor.setChartOptions) {
          setTimeout(function () { AV.Monitor.setChartOptions({}); }, 50);
        }
      } else if (action === 'export-pdf') {
        handleExportPDF();
      } else if (action === 'export-docx') {
        handleExportDOCX();
      } else if (action === 'print-case') {
        window.print();
      } else if (action === 'open-add-pharmacy-drug') {
        openPharmacyDrugModal(null);
      } else if (action === 'edit-pharmacy-drug') {
        var did = el.getAttribute('data-drug-id');
        var dObj = AV.Storage.getAllDrugs().filter(function (x) { return x.id === did; })[0];
        if (dObj) openPharmacyDrugModal(dObj);
      } else if (action === 'del-pharmacy-drug') {
        AV.Storage.deleteCustomDrug(el.getAttribute('data-drug-id'));
        renderCurrentTab();
        showToast('Fármaco personalizado removido.', 'info');
      } else if (action === 'export-drugs-json') {
        downloadTextFile(AV.Storage.exportDrugsJSON(false), 'AnestesioVolante_Farmacos.json');
        showToast('Base de fármacos exportada!', 'success');
      } else if (action === 'trigger-import-drugs') {
        $('import-drugs-file').click();
      } else if (action === 'open-settings') {
        openSettingsModal();
      } else if (action === 'export-backup') {
        downloadTextFile(AV.Storage.exportAllBackupJSON(), 'AnestesioVolante_Backup.json');
        showToast('Backup completo baixado!', 'success');
      } else if (action === 'trigger-import-backup') {
        $('import-backup-file').click();
      }
    });

    document.body.addEventListener('input', function (evt) {
      var target = evt.target;
      if (target.id === 'patient-search-input') {
        state.searchQuery = target.value;
        var activeCaseSearch = getActiveCase();
        $('tab-pacientes').innerHTML = AV.Views.renderPacientesTab(AV.Storage.getCases(), activeCaseSearch, state.searchQuery);
        var inp = $('patient-search-input');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
        return;
      }

      var activeCase = getActiveCase();
      if (!activeCase) return;

      var pf = target.getAttribute('data-patient-field');
      var bf = target.getAttribute('data-baseline-field');
      var ff = target.getAttribute('data-fluid-field');
      var rf = target.getAttribute('data-recovery-field');
      var cf = target.getAttribute('data-case-field');

      if (pf) {
        activeCase.patient[pf] = pf === 'weightKg' ? (parseFloat(target.value) || 0) : target.value;
        if (pf === 'weightKg') recalculateProtocolVolumes(activeCase);
        AV.Storage.saveCase(activeCase);
        renderBanner();
      } else if (bf) {
        if (!activeCase.patient.baselineVitals) activeCase.patient.baselineVitals = {};
        activeCase.patient.baselineVitals[bf] = target.value;
        AV.Storage.saveCase(activeCase);
      } else if (ff) {
        if (!activeCase.fluids) activeCase.fluids = { solution: 'Ringer com Lactato', rateMlKgH: 5, rateMlH: 0 };
        activeCase.fluids[ff] = ff === 'rateMlKgH' ? (parseFloat(target.value) || 0) : target.value;
        if (AV.Calc) {
          var fc = AV.Calc.calcFluidRate(activeCase.patient.weightKg || 0, activeCase.patient.species, activeCase.fluids.rateMlKgH);
          activeCase.fluids.rateMlH = fc.rateMlH;
        }
        AV.Storage.saveCase(activeCase);
      } else if (rf) {
        if (!activeCase.recovery) activeCase.recovery = {};
        activeCase.recovery[rf] = target.value;
        AV.Storage.saveCase(activeCase);
      } else if (cf) {
        activeCase[cf] = target.value;
        AV.Storage.saveCase(activeCase);
        renderBanner();
      }
    });

    document.body.addEventListener('change', function (evt) {
      var target = evt.target;
      var activeCase = getActiveCase();
      if (target.getAttribute('data-patient-field') === 'species' && activeCase) {
        var newSp = target.value;
        if (AV.DB && AV.DB.SPECIES_RANGES[newSp] && AV.DB.SPECIES_RANGES[newSp].defaultFluidRate) {
          if (!activeCase.fluids) activeCase.fluids = { solution: 'Ringer com Lactato', rateMlKgH: 5, rateMlH: 0 };
          activeCase.fluids.rateMlKgH = AV.DB.SPECIES_RANGES[newSp].defaultFluidRate;
          recalculateProtocolVolumes(activeCase);
          AV.Storage.saveCase(activeCase);
        }
        renderBanner();
        renderCurrentTab();
        return;
      }
      if (target.getAttribute('data-fluid-field')) {
        renderCurrentTab();
      }
      if (target.id === 'import-drugs-file' && target.files && target.files[0]) {
        var r1 = new FileReader();
        r1.onload = function (e) {
          try {
            var count = AV.Storage.importDrugsJSON(e.target.result);
            renderCurrentTab();
            showToast(count + ' fármacos importados!', 'success');
          } catch (err) {
            showToast('Arquivo JSON inválido: ' + err.message, 'error');
          }
        };
        r1.readAsText(target.files[0]);
      }
      if (target.id === 'import-backup-file' && target.files && target.files[0]) {
        var r2 = new FileReader();
        r2.onload = function (e) {
          try {
            AV.Storage.importAllBackupJSON(e.target.result);
            updateHeaderAndOfflineStatus();
            saveAndRefresh(null);
            showToast('Backup restaurado com sucesso!', 'success');
          } catch (err) {
            showToast('Backup inválido: ' + err.message, 'error');
          }
        };
        r2.readAsText(target.files[0]);
      }
    });

    window.addEventListener('online', updateHeaderAndOfflineStatus);
    window.addEventListener('offline', updateHeaderAndOfflineStatus);
  }

  function registerOfflineServiceWorker() {
    if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function' && global.Capacitor.isNativePlatform()) {
      return; // APK já contém todos os arquivos embutidos localmente
    }
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // Silencioso caso bloqueado em preview local
      });
    }
  }

  function init() {
    AV.Storage.seedDemoCaseIfEmpty();
    updateHeaderAndOfflineStatus();
    renderBanner();
    bindEvents();
    renderCurrentTab();
    registerOfflineServiceWorker();
  }

  AV.App = {
    init: init,
    switchTab: switchTab,
    showToast: showToast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
