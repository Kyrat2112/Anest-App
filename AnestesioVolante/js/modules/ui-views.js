/**
 * AnestesioVolante - Renderização de Telas e Modais (Mobile-First)
 * Inclui seletor dinâmico de espécies/raças, guia de manejo (traqueotubo/equipo/glicemia),
 * observações com faixa de uso nos fármacos, montador de FLK/Bomba de Seringa (5/10/20 mL)
 * e painel de ajuste fino de infusões no Monitor Ao Vivo.
 * Sem ES modules — anexado em window.AV.Views.
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getAsaBadgeClass(asaClass, isEmergency) {
    var s = String(asaClass || 'ASA I').toUpperCase();
    var cls = 'asa-1';
    if (s.indexOf('V') !== -1 && s.indexOf('IV') === -1) cls = 'asa-5';
    else if (s.indexOf('IV') !== -1) cls = 'asa-4';
    else if (s.indexOf('III') !== -1) cls = 'asa-3';
    else if (s.indexOf('II') !== -1) cls = 'asa-2';
    return isEmergency ? (cls + ' asa-e') : cls;
  }

  function getAsaLabel(asaClass, isEmergency) {
    var base = String(asaClass || 'ASA I').trim();
    if (!base) base = 'ASA I';
    return isEmergency ? (base + '-E') : base;
  }

  function getSpeciesList() {
    var ranges = (AV.DB && AV.DB.SPECIES_RANGES) ? AV.DB.SPECIES_RANGES : {};
    return Object.keys(ranges).map(function (k) { return ranges[k]; });
  }

  function getSpeciesInfo(speciesId) {
    var ranges = (AV.DB && AV.DB.SPECIES_RANGES) ? AV.DB.SPECIES_RANGES : {};
    return ranges[speciesId] || ranges.canino || { label: 'Canino', sigla: 'CAN', icon: '🐾', breeds: [] };
  }

  function renderSpeciesOptions(selectedId) {
    var list = getSpeciesList();
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var sp = list[i];
      html += '<option value="' + esc(sp.id) + '"' + (selectedId === sp.id ? ' selected' : '') + '>' + esc(sp.icon + ' ' + sp.label) + '</option>';
    }
    return html;
  }

  function renderBreedDatalist(datalistId, speciesId) {
    var sp = getSpeciesInfo(speciesId);
    var breeds = Array.isArray(sp.breeds) ? sp.breeds : [];
    var html = '<datalist id="' + esc(datalistId) + '">';
    for (var i = 0; i < breeds.length; i++) {
      html += '<option value="' + esc(breeds[i]) + '"></option>';
    }
    html += '</datalist>';
    return html;
  }

  function getStatusLabel(status) {
    var map = {
      planejamento: 'Planejamento',
      em_cirurgia: 'Em Cirurgia',
      recuperacao: 'Recuperação',
      finalizado: 'Finalizado'
    };
    return map[status] || 'Planejamento';
  }

  function formatDateShort(iso) {
    if (!iso) return 'Hoje';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      var dd = d.getDate() < 10 ? '0' + d.getDate() : d.getDate();
      var mm = (d.getMonth() + 1) < 10 ? '0' + (d.getMonth() + 1) : (d.getMonth() + 1);
      return dd + '/' + mm + '/' + d.getFullYear();
    } catch (e) {
      return '';
    }
  }

  function renderPatientBanner(activeCase) {
    if (!activeCase || !activeCase.patient) {
      return (
        '<div class="patient-banner-info">' +
          '<div class="patient-banner-name">Nenhum paciente selecionado</div>' +
          '<div class="patient-banner-meta">Crie ou selecione um paciente na aba Pacientes</div>' +
        '</div>' +
        '<button type="button" class="btn btn-sm btn-primary" data-action="new-patient">+ Novo</button>'
      );
    }

    var p = activeCase.patient;
    var sp = getSpeciesInfo(p.species);
    var asaCls = getAsaBadgeClass(p.asaClass, p.asaEmergency);
    var asaLbl = getAsaLabel(p.asaClass, p.asaEmergency);
    var wText = p.weightKg ? (Number(p.weightKg).toFixed(2).replace(/\.?0+$/, '') + ' kg') : '-- kg';

    return (
      '<div class="patient-banner-info">' +
        '<div class="patient-banner-name">' +
          esc(sp.icon) + ' ' + esc(p.name || 'Paciente sem nome') +
          ' <span style="font-weight:500;font-size:0.82rem;opacity:0.8;">(' + esc(wText) + ')</span>' +
        '</div>' +
        '<div class="patient-banner-meta">' +
          esc(p.procedure || 'Procedimento não definido') +
          (p.clinicName ? (' • ' + esc(p.clinicName)) : '') +
        '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
        '<span class="asa-badge ' + asaCls + '">' + esc(asaLbl) + '</span>' +
      '</div>'
    );
  }

  // =========================================================================
  // ABA 1: PACIENTES & FICHAS
  // =========================================================================
  function renderPacientesTab(cases, activeCase, searchQuery) {
    var q = String(searchQuery || '').trim().toLowerCase();
    var filtered = (cases || []).filter(function (c) {
      if (!q) return true;
      var p = c.patient || {};
      var hay = [p.name, p.breed, p.procedure, p.clinicName, p.tutorName, p.species].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var html = '';

    html +=
      '<div class="section-header">' +
        '<div>' +
          '<h1 class="section-title">Fichas Anestésicas</h1>' +
          '<p class="section-subtitle">Atendimentos volantes salvos offline no aparelho</p>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="btn btn-sm btn-primary" data-action="new-patient">+ Novo</button>' +
        '</div>' +
      '</div>';

    html +=
      '<div class="card card-compact">' +
        '<div class="input-row" style="grid-template-columns:1fr auto;align-items:center;margin-bottom:0;">' +
          '<input type="search" class="form-control" id="patient-search-input" placeholder="Buscar por paciente, clínica, tutor..." value="' + esc(searchQuery || '') + '" />' +
          '<button type="button" class="btn btn-sm btn-outline" data-action="load-demo" title="Gerar ficha de exemplo completa para testar">Exemplo</button>' +
        '</div>' +
      '</div>';

    if (!filtered.length) {
      html +=
        '<div class="card empty-state">' +
          '<div style="font-size:2.2rem;margin-bottom:8px;">🩺</div>' +
          '<strong>Nenhuma ficha encontrada</strong>' +
          '<p class="form-hint" style="margin:6px 0 14px;">Cadastre seu primeiro paciente ou carregue o caso demonstrativo completo.</p>' +
          '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary" data-action="new-patient">+ Cadastrar Paciente</button>' +
            '<button type="button" class="btn btn-outline" data-action="load-demo">Carregar Caso Exemplo (Thor)</button>' +
          '</div>' +
        '</div>';
      return html;
    }

    html += '<div class="card">';
    html += '<div class="card-header"><span class="card-title">Pacientes (' + filtered.length + ')</span><span class="card-subtitle">Toque para selecionar</span></div>';
    for (var i = 0; i < filtered.length; i++) {
      var c = filtered[i];
      var p = c.patient || {};
      var sp = getSpeciesInfo(p.species);
      var isSel = activeCase && activeCase.id === c.id;
      var asaCls = getAsaBadgeClass(p.asaClass, p.asaEmergency);
      var asaLbl = getAsaLabel(p.asaClass, p.asaEmergency);
      var readCount = Array.isArray(c.monitoring) ? c.monitoring.length : 0;

      html +=
        '<div class="list-item ' + (isSel ? 'selected' : '') + '" data-action="select-case" data-case-id="' + esc(c.id) + '" style="margin-bottom:8px;cursor:pointer;flex-direction:column;align-items:stretch;">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<div style="min-width:0;">' +
              '<div style="font-weight:700;font-size:0.98rem;">' + esc(sp.icon) + ' ' + esc(p.name || 'Sem nome') +
                ' <span style="font-weight:500;font-size:0.82rem;color:var(--text-secondary);">• ' + esc(p.weightKg || '--') + ' kg</span>' +
              '</div>' +
              '<div style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">' +
                esc(sp.label) + (p.breed ? (' • ' + esc(p.breed)) : '') +
              '</div>' +
              '<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px;">' +
                esc(p.procedure || 'Procedimento não informado') +
              '</div>' +
              '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">' +
                esc(p.clinicName || 'Clínica não informada') + ' • ' + formatDateShort(c.createdAt) + ' • ' + readCount + ' leituras' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">' +
              '<span class="asa-badge ' + asaCls + '">' + esc(asaLbl) + '</span>' +
              '<span style="font-size:0.7rem;font-weight:600;color:var(--color-primary);">' + esc(getStatusLabel(c.status)) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-sm btn-outline" data-action="edit-case" data-case-id="' + esc(c.id) + '">Editar Dados</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-action="dup-case" data-case-id="' + esc(c.id) + '">Duplicar</button>' +
            '<button type="button" class="btn btn-sm btn-ghost" style="color:var(--color-danger);" data-action="del-case" data-case-id="' + esc(c.id) + '">Excluir</button>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';

    if (activeCase) {
      var ap = activeCase.patient || {};
      var spActive = getSpeciesInfo(ap.species);
      var breeds = Array.isArray(spActive.breeds) ? spActive.breeds : [];

      html +=
        '<div class="card">' +
          '<div class="card-header">' +
            '<div><span class="card-title">Cadastro do Paciente Ativo</span><div class="card-subtitle">Alterações salvam automaticamente offline</div></div>' +
            '<select class="form-select" style="width:auto;min-height:36px;padding:4px 30px 4px 10px;font-size:0.8rem;" data-case-field="status">' +
              '<option value="planejamento"' + (activeCase.status === 'planejamento' ? ' selected' : '') + '>Planejamento</option>' +
              '<option value="em_cirurgia"' + (activeCase.status === 'em_cirurgia' ? ' selected' : '') + '>Em Cirurgia</option>' +
              '<option value="recuperacao"' + (activeCase.status === 'recuperacao' ? ' selected' : '') + '>Recuperação</option>' +
              '<option value="finalizado"' + (activeCase.status === 'finalizado' ? ' selected' : '') + '>Finalizado</option>' +
            '</select>' +
          '</div>' +
          '<div class="input-row">' +
            '<div class="form-group"><label class="form-label">Nome do Paciente</label><input type="text" class="form-control" data-patient-field="name" value="' + esc(ap.name) + '" placeholder="Ex: Thor" /></div>' +
            '<div class="form-group"><label class="form-label">Espécie</label>' +
              '<select class="form-select" data-patient-field="species">' + renderSpeciesOptions(ap.species || 'canino') + '</select>' +
            '</div>' +
          '</div>' +
          '<div class="input-row-3">' +
            '<div class="form-group"><label class="form-label">Peso (kg)</label><input type="number" step="0.01" min="0.02" class="form-control" data-patient-field="weightKg" value="' + esc(ap.weightKg) + '" /></div>' +
            '<div class="form-group"><label class="form-label">Raça (escolha/digite)</label>' +
              '<input type="text" class="form-control" list="active-breed-list" data-patient-field="breed" value="' + esc(ap.breed) + '" placeholder="Toque ou digite..." />' +
              renderBreedDatalist('active-breed-list', ap.species || 'canino') +
            '</div>' +
            '<div class="form-group"><label class="form-label">Idade</label><input type="text" class="form-control" data-patient-field="age" value="' + esc(ap.age) + '" placeholder="Ex: 4 anos" /></div>' +
          '</div>';

      // Chips rápidos de raça (primeiras 6 raças da espécie selecionada para 1 toque no celular!)
      if (breeds.length) {
        html += '<div style="margin-bottom:12px;"><div class="form-hint" style="margin-bottom:6px;">Raças rápidas (' + esc(spActive.label) + '):</div><div class="chip-group">';
        var maxQuick = Math.min(8, breeds.length);
        for (var bi = 0; bi < maxQuick; bi++) {
          var br = breeds[bi];
          html += '<button type="button" class="chip ' + (ap.breed === br ? 'active' : '') + '" data-action="quick-breed" data-breed="' + esc(br) + '" style="min-height:30px;padding:4px 10px;font-size:0.74rem;">' + esc(br) + '</button>';
        }
        html += '</div></div>';
      }

      html +=
          '<div class="input-row">' +
            '<div class="form-group"><label class="form-label">Sexo</label>' +
              '<select class="form-select" data-patient-field="sex">' +
                '<option value=""' + (!ap.sex ? ' selected' : '') + '>Selecionar...</option>' +
                '<option value="Macho Inteiro"' + (ap.sex === 'Macho Inteiro' ? ' selected' : '') + '>Macho Inteiro</option>' +
                '<option value="Macho Castrado"' + (ap.sex === 'Macho Castrado' ? ' selected' : '') + '>Macho Castrado</option>' +
                '<option value="Fêmea Inteira"' + (ap.sex === 'Fêmea Inteira' ? ' selected' : '') + '>Fêmea Inteira</option>' +
                '<option value="Fêmea Castrada"' + (ap.sex === 'Fêmea Castrada' ? ' selected' : '') + '>Fêmea Castrada</option>' +
              '</select>' +
            '</div>' +
            '<div class="form-group"><label class="form-label">Tutor</label><input type="text" class="form-control" data-patient-field="tutorName" value="' + esc(ap.tutorName) + '" placeholder="Nome do tutor" /></div>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">Procedimento Cirúrgico / Diagnóstico</label><input type="text" class="form-control" data-patient-field="procedure" value="' + esc(ap.procedure) + '" placeholder="Ex: OSH Eletiva, Tartarectomia, Osteossíntese..." /></div>' +
          '<div class="input-row">' +
            '<div class="form-group"><label class="form-label">Clínica / Hospital (Volante)</label><input type="text" class="form-control" data-patient-field="clinicName" value="' + esc(ap.clinicName) + '" placeholder="Onde será a cirurgia" /></div>' +
            '<div class="form-group"><label class="form-label">Cirurgião Responsável</label><input type="text" class="form-control" data-patient-field="veterinarian" value="' + esc(ap.veterinarian) + '" placeholder="Dr(a)..." /></div>' +
          '</div>' +
          '<div style="display:flex;justify-content:flex-end;">' +
            '<button type="button" class="btn btn-primary" data-action="go-tab" data-tab="pre">Ir para Pré-Anestésico →</button>' +
          '</div>' +
        '</div>';
    }

    return html;
  }

  // =========================================================================
  // ABA 2: AVALIAÇÃO PRÉ-ANESTÉSICA & ASA + GUIA DE MANEJO
  // =========================================================================
  function renderPreAnestesicoTab(activeCase) {
    if (!activeCase) {
      return '<div class="card empty-state"><p>Selecione ou crie um paciente primeiro na aba Pacientes.</p><button type="button" class="btn btn-primary" data-action="go-tab" data-tab="pacientes">Ir para Pacientes</button></div>';
    }

    var p = activeCase.patient || {};
    var bv = p.baselineVitals || {};
    var sp = getSpeciesInfo(p.species);
    var asaList = (AV.DB && AV.DB.ASA_CLASSES) ? AV.DB.ASA_CLASSES : [];
    var comorbList = (AV.DB && AV.DB.COMORBIDITIES_LIST) ? AV.DB.COMORBIDITIES_LIST : [];
    var selectedComorb = Array.isArray(p.comorbidities) ? p.comorbidities : [];

    var tube = (AV.Calc && p.weightKg) ? AV.Calc.calcEndotrachealTube(p.weightKg) : null;
    var equipo = (AV.Calc && p.weightKg) ? AV.Calc.calcEquipoType(p.weightKg) : '';

    var selectedAsaObj = null;
    for (var i = 0; i < asaList.length; i++) {
      if (asaList[i].id === p.asaClass) {
        selectedAsaObj = asaList[i];
        break;
      }
    }

    var html = '';
    html +=
      '<div class="section-header">' +
        '<div>' +
          '<h1 class="section-title">Avaliação Pré-Anestésica</h1>' +
          '<p class="section-subtitle">' + esc(sp.icon + ' ' + sp.label) + ' • Exame basal, manejo e ASA</p>' +
        '</div>' +
        '<span class="asa-badge ' + getAsaBadgeClass(p.asaClass, p.asaEmergency) + '">' + esc(getAsaLabel(p.asaClass, p.asaEmergency)) + '</span>' +
      '</div>';

    // Guia Rápido de Manejo do Paciente (baseado na Página 1 das anotações)
    if (p.weightKg) {
      html +=
        '<div class="card card-compact" style="border-left:4px solid var(--color-primary);">' +
          '<div class="card-header" style="margin-bottom:6px;"><span class="card-title">Guia Rápido de Manejo (' + esc(p.weightKg) + ' kg)</span><span class="card-subtitle">' + esc(sp.sigla || '') + '</span></div>' +
          '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;font-size:0.78rem;color:var(--text-secondary);">' +
            '<div><strong>Traqueotubo (√Peso×4):</strong> ' + (tube ? (tube.smaller + ' / <strong>' + tube.suggested + '</strong> / ' + tube.larger + ' mm') : '--') + '</div>' +
            '<div><strong>Equipo:</strong> ' + esc(equipo || '--') + '</div>' +
            '<div><strong>Glicemia Ref.:</strong> ' + esc(sp.glucoseRange || '60–130 mg/dL') + '</div>' +
            '<div><strong>Jejum Ideal:</strong> Hídrico 2–4h | Alim. 6–8h</div>' +
          '</div>' +
        '</div>';
    }

    // Classificação ASA
    html += '<div class="card">';
    html += '<div class="card-header"><span class="card-title">Classificação ASA</span><span class="card-subtitle">Risco anestésico</span></div>';
    html += '<div class="chip-group" style="margin-bottom:10px;">';
    for (var a = 0; a < asaList.length; a++) {
      var asa = asaList[a];
      var isAct = p.asaClass === asa.id;
      html += '<button type="button" class="chip ' + (isAct ? 'active' : '') + '" data-action="set-asa" data-asa="' + esc(asa.id) + '">' + esc(asa.id) + '</button>';
    }
    html +=
      '<button type="button" class="chip ' + (p.asaEmergency ? 'active' : '') + '" data-action="toggle-asa-e" style="' + (p.asaEmergency ? 'background:#BE185D;border-color:#BE185D;' : '') + '">' +
        '🚨 Emergência (E)' +
      '</button>';
    html += '</div>';

    if (selectedAsaObj) {
      html +=
        '<div class="alert-banner alert-banner-info" style="flex-direction:column;gap:4px;">' +
          '<strong>' + esc(selectedAsaObj.title) + (p.asaEmergency ? ' + E (Emergência)' : '') + '</strong>' +
          '<span>' + esc(selectedAsaObj.description) + '</span>' +
          '<span style="font-size:0.76rem;opacity:0.85;"><em>Exemplos:</em> ' + esc(selectedAsaObj.examples) + '</span>' +
        '</div>';
    }
    html += '</div>';

    // Parâmetros Basais & Jejum
    html +=
      '<div class="card">' +
        '<div class="card-header"><span class="card-title">Exame Físico & Sinais Basais</span><span class="card-subtitle">Pré-MPA</span></div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">Jejum (h)</label><input type="text" class="form-control" data-patient-field="fastingHours" value="' + esc(p.fastingHours) + '" placeholder="Ex: 8h / 2h" /></div>' +
          '<div class="form-group"><label class="form-label">Mucosas</label>' +
            '<select class="form-select" data-baseline-field="mucosa">' +
              '<option value="Normocorada"' + (bv.mucosa === 'Normocorada' ? ' selected' : '') + '>Normocorada</option>' +
              '<option value="Pálida / Hipocorada"' + (bv.mucosa === 'Pálida / Hipocorada' ? ' selected' : '') + '>Hipocorada</option>' +
              '<option value="Congesta / Hiperêmica"' + (bv.mucosa === 'Congesta / Hiperêmica' ? ' selected' : '') + '>Congesta</option>' +
              '<option value="Ictérica"' + (bv.mucosa === 'Ictérica' ? ' selected' : '') + '>Ictérica</option>' +
              '<option value="Cianótica"' + (bv.mucosa === 'Cianótica' ? ' selected' : '') + '>Cianótica</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">TPC</label>' +
            '<select class="form-select" data-baseline-field="tpc">' +
              '<option value="1-2s"' + (bv.tpc === '1-2s' ? ' selected' : '') + '>&lt; 2s</option>' +
              '<option value="2-3s"' + (bv.tpc === '2-3s' ? ' selected' : '') + '>2-3s</option>' +
              '<option value="> 3s"' + (bv.tpc === '> 3s' ? ' selected' : '') + '>&gt; 3s</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="input-row">' +
          '<div class="form-group"><label class="form-label">Hidratação</label>' +
            '<select class="form-select" data-patient-field="hydration">' +
              '<option value="Normoidratado"' + ((p.hydration || 'Normoidratado') === 'Normoidratado' ? ' selected' : '') + '>Normoidratado</option>' +
              '<option value="Desidratação Leve (5%)"' + (p.hydration === 'Desidratação Leve (5%)' ? ' selected' : '') + '>Desidratação Leve (5%)</option>' +
              '<option value="Desidratação Moderada (6-8%)"' + (p.hydration === 'Desidratação Moderada (6-8%)' ? ' selected' : '') + '>Desidratação Moderada (6-8%)</option>' +
              '<option value="Desidratação Grave (>10%)"' + (p.hydration === 'Desidratação Grave (>10%)' ? ' selected' : '') + '>Desidratação Grave (&gt;10%)</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">Ausculta Cardiopulmonar</label><input type="text" class="form-control" data-patient-field="auscultation" value="' + esc(p.auscultation || '') + '" placeholder="Bulhas normofonéticas..." /></div>' +
        '</div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">FC Basal (bpm)</label><input type="number" class="form-control" data-baseline-field="hr" value="' + esc(bv.hr) + '" placeholder="110" /></div>' +
          '<div class="form-group"><label class="form-label">FR Basal (mpm)</label><input type="number" class="form-control" data-baseline-field="rr" value="' + esc(bv.rr) + '" placeholder="24" /></div>' +
          '<div class="form-group"><label class="form-label">Temp (°C)</label><input type="number" step="0.1" class="form-control" data-baseline-field="temp" value="' + esc(bv.temp) + '" placeholder="38.5" /></div>' +
        '</div>' +
        '<div class="input-row-3">' +
          '<div class="form-group"><label class="form-label">PAS (mmHg)</label><input type="number" class="form-control" data-baseline-field="sbp" value="' + esc(bv.sbp) + '" placeholder="130" /></div>' +
          '<div class="form-group"><label class="form-label">PAM (mmHg)</label><input type="number" class="form-control" data-baseline-field="mbp" value="' + esc(bv.mbp) + '" placeholder="95" /></div>' +
          '<div class="form-group"><label class="form-label">SpO₂ (%)</label><input type="number" class="form-control" data-baseline-field="spo2" value="' + esc(bv.spo2) + '" placeholder="98" /></div>' +
        '</div>' +
        '<div class="input-row">' +
          '<div class="form-group"><label class="form-label">Glicemia Basal (mg/dL)</label><input type="text" class="form-control" data-patient-field="glucose" value="' + esc(p.glucose || '') + '" placeholder="Ex: 88 mg/dL" /></div>' +
          '<div class="form-group"><label class="form-label">Sonda / Via Aérea</label><input type="text" class="form-control" data-patient-field="ettSize" value="' + esc(p.ettSize || (tube ? (tube.suggested + ' mm') : '')) + '" placeholder="Ex: TET 8,0 mm / Máscara" /></div>' +
        '</div>' +
      '</div>';

    // Dicas de Monitoração da Espécie (Páginas 13-19)
    if (Array.isArray(sp.monitoringTips) && sp.monitoringTips.length) {
      html += '<div class="card card-compact"><div class="card-header"><span class="card-title">Referências & Onde Monitorar (' + esc(sp.label) + ')</span></div>';
      html += '<div style="display:flex;flex-direction:column;gap:4px;font-size:0.78rem;color:var(--text-secondary);">';
      for (var mt = 0; mt < sp.monitoringTips.length; mt++) {
        html += '<div>• ' + esc(sp.monitoringTips[mt]) + '</div>';
      }
      html += '</div></div>';
    }

    // Comorbidades
    html += '<div class="card">';
    html += '<div class="card-header"><span class="card-title">Comorbidades & Pontos de Atenção</span><span class="card-subtitle">Toque para marcar</span></div>';
    html += '<div class="chip-group" style="margin-bottom:10px;">';
    for (var c = 0; c < comorbList.length; c++) {
      var cb = comorbList[c];
      var marked = selectedComorb.indexOf(cb.id) !== -1;
      html += '<button type="button" class="chip ' + (marked ? 'active' : '') + '" data-action="toggle-comorb" data-comorb="' + esc(cb.id) + '">' + esc(cb.label) + '</button>';
    }
    html += '</div>';

    if (selectedComorb.length) {
      html += '<div class="alert-banner alert-banner-warning" style="flex-direction:column;gap:4px;margin-bottom:10px;">';
      html += '<strong>Atenção Anestésica:</strong>';
      for (var sc = 0; sc < comorbList.length; sc++) {
        if (selectedComorb.indexOf(comorbList[sc].id) !== -1) {
          html += '<span style="font-size:0.78rem;">• <strong>' + esc(comorbList[sc].label) + ':</strong> ' + esc(comorbList[sc].note) + '</span>';
        }
      }
      html += '</div>';
    }

    html +=
      '<div class="form-group"><label class="form-label">Exames Laboratoriais / Complementares</label><input type="text" class="form-control" data-patient-field="exams" value="' + esc(p.exams || '') + '" placeholder="Hemograma, Ureia/Crea, ALT/FA, Eco, Rx..." /></div>' +
      '<div class="form-group"><label class="form-label">Observações Pré-Anestésicas / Alergias</label><textarea class="form-textarea" data-patient-field="preAnestheticNotes" placeholder="Anote particularidades clínicas, histórico anestésico prévio...">' + esc(p.preAnestheticNotes || '') + '</textarea></div>' +
      '<div style="display:flex;justify-content:flex-end;">' +
        '<button type="button" class="btn btn-primary" data-action="go-tab" data-tab="farmacos">Ir para Fármacos →</button>' +
      '</div>';
    html += '</div>';

    return html;
  }

  // =========================================================================
  // ABA 3: PROTOCOLO FARMACOLÓGICO (MPA, INDUÇÃO, INFUSÃO/FLK, MANUTENÇÃO)
  // =========================================================================
  function renderFarmacosTab(activeCase) {
    if (!activeCase) {
      return '<div class="card empty-state"><p>Selecione ou crie um paciente primeiro na aba Pacientes.</p><button type="button" class="btn btn-primary" data-action="go-tab" data-tab="pacientes">Ir para Pacientes</button></div>';
    }

    var p = activeCase.patient || {};
    var weightKg = Number(p.weightKg) || 0;
    var proto = activeCase.protocol || { mpa: [], inducao: [], infusao: [], manutencao: [] };
    var fluids = activeCase.fluids || { solution: 'Ringer com Lactato', rateMlKgH: 5, rateMlH: weightKg * 5 };
    var fluidCalc = (AV.Calc && weightKg > 0) ? AV.Calc.calcFluidRate(weightKg, p.species, fluids.rateMlKgH) : { rateMlH: 0, macroDropsMin: 0, microDropsMin: 0 };
    var equipoStr = (AV.Calc && weightKg > 0) ? AV.Calc.calcEquipoType(weightKg) : 'Macrogotas / Microgotas';

    var allDrugs = AV.Storage ? AV.Storage.getAllDrugs() : [];
    var drugById = {};
    for (var di = 0; di < allDrugs.length; di++) {
      drugById[allDrugs[di].id] = allDrugs[di];
    }

    var phases = [
      { key: 'mpa', title: 'MPA (Medicação Pré-Anestésica)', css: 'phase-mpa', desc: 'Puxar sempre o de maior quantidade primeiro' },
      { key: 'inducao', title: 'Indução & Co-Indução', css: 'phase-inducao', desc: 'Propofol, Fentanil (bolus), Cetamina, Midazolam...' },
      { key: 'infusao', title: 'Infusão Contínua (CRI / FLK / TIVA)', css: 'phase-analgesia', desc: 'Bomba de seringa (5/10/20 mL) ou bolsa' },
      { key: 'manutencao', title: 'Manutenção / Bloqueios / Resgate / Pós-Op', css: 'phase-manutencao', desc: 'Inalatórios, bloqueios, antagonistas e antibióticos' }
    ];

    var html = '';
    html +=
      '<div class="section-header">' +
        '<div>' +
          '<h1 class="section-title">Protocolo de Fármacos</h1>' +
          '<p class="section-subtitle">Cálculo automático para <strong>' + esc(p.name || 'Paciente') + ' (' + esc(weightKg || '--') + ' kg)</strong></p>' +
        '</div>' +
        '<button type="button" class="btn btn-sm btn-outline" data-action="recalc-protocol" title="Recalcular todos os volumes com o peso atual">Recalcular</button>' +
      '</div>';

    for (var ph = 0; ph < phases.length; ph++) {
      var phase = phases[ph];
      var items = Array.isArray(proto[phase.key]) ? proto[phase.key] : [];

      html +=
        '<div class="drug-phase-card ' + phase.css + '">' +
          '<div class="drug-phase-header" style="flex-wrap:wrap;gap:8px;">' +
            '<div>' +
              '<div class="drug-phase-title">' + esc(phase.title) + '</div>' +
              '<div class="card-subtitle">' + esc(phase.desc) + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              (phase.key === 'infusao' ? '<button type="button" class="btn btn-sm btn-secondary" data-action="open-flk-builder">⚡ Montar FLK / Seringa</button>' : '') +
              '<button type="button" class="btn btn-sm btn-primary" data-action="open-add-drug" data-phase="' + esc(phase.key) + '">+ Fármaco</button>' +
            '</div>' +
          '</div>' +
          '<div class="drug-phase-body">';

      if (!items.length) {
        html += '<div style="text-align:center;padding:12px 6px;font-size:0.82rem;color:var(--text-muted);">Nenhum fármaco adicionado nesta fase.</div>';
      } else {
        for (var idx = 0; idx < items.length; idx++) {
          var item = items[idx];
          var isInf = phase.key === 'infusao' || /\/h$|\/min$/i.test(String(item.unit || ''));
          var mainResult = '';
          var subResult = '';
          var dbRef = item.drugId ? drugById[item.drugId] : null;
          var rangeObs = item.doseRangeText || (dbRef && dbRef.doseRangeText) || '';

          if (isInf && item.targetFlowMlH != null && Number(item.targetFlowMlH) > 0 && item.bagVolumeMl) {
            mainResult = (AV.Calc ? AV.Calc.formatVolume(item.targetFlowMlH) : item.targetFlowMlH) + ' mL/h';
            subResult = 'Seringa ' + item.bagVolumeMl + ' mL';
          } else if (isInf && item.rateMlH != null && Number(item.rateMlH) > 0) {
            mainResult = (AV.Calc ? AV.Calc.formatVolume(item.rateMlH) : item.rateMlH) + ' mL/h';
            subResult = (item.mgPerHour ? (AV.Calc ? AV.Calc.formatVolume(item.mgPerHour) : item.mgPerHour) + ' mg/h' : 'Bomba pura');
          } else if (item.volumeMl != null && Number(item.volumeMl) > 0) {
            mainResult = (AV.Calc ? AV.Calc.formatVolume(item.volumeMl) : item.volumeMl) + ' mL';
            subResult = (item.totalMg ? (AV.Calc ? AV.Calc.formatVolume(item.totalMg) : item.totalMg) + ' mg' : '');
          } else {
            mainResult = esc(item.dose) + ' ' + esc(item.unit || '');
            subResult = esc(item.route || 'Inalatória');
          }

          html +=
            '<div class="drug-row">' +
              '<div class="drug-info">' +
                '<div class="drug-name">' + esc(item.name) + '</div>' +
                '<div class="drug-meta">' +
                  'Dose: <strong>' + esc(item.dose) + ' ' + esc(item.unit || '') + '</strong>' +
                  (item.concentrationMgMl ? (' • Conc: ' + esc(item.concentrationMgMl) + ' mg/mL') : '') +
                  (item.route ? (' • Via: ' + esc(item.route)) : '') +
                  (item.time ? (' • ' + esc(item.time)) : '') +
                '</div>' +
                (rangeObs ? ('<div class="form-hint" style="color:var(--color-primary-dark);font-weight:600;">Faixa: ' + esc(rangeObs) + '</div>') : '') +
                (item.addDrugMl ? ('<div class="drug-cri-box">Preparo: aspirar <strong>' + esc(item.addDrugMl) + ' mL</strong>' + (item.diluentMl != null ? (' + ' + esc(item.diluentMl) + ' mL SF 0,9%') : '') + ' (Seringa ' + esc(item.bagVolumeMl) + ' mL a <strong>' + esc(item.targetFlowMlH) + ' mL/h</strong>)</div>') : '') +
                (item.notes ? ('<div class="form-hint">' + esc(item.notes) + '</div>') : '') +
              '</div>' +
              '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">' +
                '<div class="drug-dose-result">' +
                  '<div class="drug-volume">' + esc(mainResult) + '</div>' +
                  (subResult ? ('<div class="drug-mg">' + esc(subResult) + '</div>') : '') +
                '</div>' +
                '<div style="display:flex;gap:4px;">' +
                  '<button type="button" class="btn btn-sm btn-ghost" data-action="edit-proto-drug" data-phase="' + esc(phase.key) + '" data-drug-item-id="' + esc(item.id) + '" title="Editar">✎</button>' +
                  '<button type="button" class="btn btn-sm btn-ghost" style="color:var(--color-danger);" data-action="del-proto-drug" data-phase="' + esc(phase.key) + '" data-drug-item-id="' + esc(item.id) + '" title="Remover">✕</button>' +
                '</div>' +
              '</div>' +
            '</div>';
        }
      }

      html += '</div></div>';
    }

    html +=
      '<div class="card">' +
        '<div class="card-header"><span class="card-title">Fluidoterapia Transoperatória</span><span class="card-subtitle">' + esc(equipoStr) + '</span></div>' +
        '<div class="input-row">' +
          '<div class="form-group"><label class="form-label">Solução</label>' +
            '<select class="form-select" data-fluid-field="solution">' +
              '<option value="Ringer com Lactato"' + (fluids.solution === 'Ringer com Lactato' ? ' selected' : '') + '>Ringer com Lactato</option>' +
              '<option value="NaCl 0,9%"' + (fluids.solution === 'NaCl 0,9%' ? ' selected' : '') + '>SF NaCl 0,9%</option>' +
              '<option value="Ringer Simples"' + (fluids.solution === 'Ringer Simples' ? ' selected' : '') + '>Ringer Simples</option>' +
              '<option value="Glicofisiológico"' + (fluids.solution === 'Glicofisiológico' ? ' selected' : '') + '>Glicofisiológico</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">Taxa (mL/kg/h)</label><input type="number" step="0.5" min="0" class="form-control" data-fluid-field="rateMlKgH" value="' + esc(fluids.rateMlKgH) + '" /></div>' +
        '</div>' +
        '<div class="alert-banner alert-banner-info">' +
          '<span>Vazão: <strong>' + esc(fluidCalc.rateMlH) + ' mL/h</strong> • Macrogotas (20 gts/mL): <strong>' + esc(fluidCalc.macroDropsMin) + ' gts/min</strong> • Microgotas (60 gts/mL): <strong>' + esc(fluidCalc.microDropsMin) + ' mcgts/min</strong></span>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:10px;">' +
          '<button type="button" class="btn btn-primary" data-action="go-tab" data-tab="monitor">Abrir Monitor Ao Vivo →</button>' +
        '</div>' +
      '</div>';

    return html;
  }

  // =========================================================================
  // ABA 4: MONITORAMENTO TRANSOPERATÓRIO & AJUSTE FINO DE INFUSÕES
  // =========================================================================
  function renderMonitorTab(activeCase, timerText, visibleSeries, chartPrefs) {
    if (!activeCase) {
      return '<div class="card empty-state"><p>Selecione ou crie um paciente primeiro na aba Pacientes.</p><button type="button" class="btn btn-primary" data-action="go-tab" data-tab="pacientes">Ir para Pacientes</button></div>';
    }

    var p = activeCase.patient || {};
    var readings = Array.isArray(activeCase.monitoring) ? activeCase.monitoring : [];
    var events = Array.isArray(activeCase.events) ? activeCase.events : [];
    var infusions = (activeCase.protocol && Array.isArray(activeCase.protocol.infusao)) ? activeCase.protocol.infusao : [];
    var latest = readings.length ? readings[readings.length - 1] : null;
    var sp = getSpeciesInfo(p.species);
    var isRunning = Boolean(activeCase.monitoringStartedAt && !activeCase.monitoringEndedAt);

    function vitalAlertClass(key, val) {
      if (val === null || val === undefined || val === '' || !AV.Calc) return '';
      var st = AV.Calc.checkVitalStatus(p.species, key, val);
      if (st === 'high') return 'alert-high';
      if (st === 'low') return 'alert-low';
      return '';
    }

    function vitalAlertAttr(key, val) {
      if (val === null || val === undefined || val === '' || !AV.Calc) return '';
      var st = AV.Calc.checkVitalStatus(p.species, key, val);
      if (st === 'high') return ' data-alert="ALTO"';
      if (st === 'low') return ' data-alert="BAIXO"';
      return '';
    }

    var alerts = (latest && AV.Monitor) ? AV.Monitor.evaluateAlerts(p.species, latest) : [];

    var html = '';
    html +=
      '<div class="monitor-status-bar">' +
        '<div>' +
          '<div class="monitor-timer">' +
            '<span class="ecg-pulse-dot" style="' + (isRunning ? '' : 'animation:none;opacity:0.45;') + '"></span>' +
            '<span id="monitor-timer-display">' + esc(timerText || '00:00') + '</span>' +
          '</div>' +
          '<div style="font-size:0.72rem;color:var(--monitor-text-muted);">' +
            esc(sp.label) + ' • ' + readings.length + ' registros • ' + (isRunning ? 'Monitorando ao vivo' : (activeCase.monitoringEndedAt ? 'Finalizado' : 'Pronto para iniciar')) +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          (!isRunning
            ? '<button type="button" class="btn btn-sm btn-primary" data-action="start-monitoring">▶ Iniciar</button>'
            : '<button type="button" class="btn btn-sm btn-danger" data-action="stop-monitoring">■ Finalizar</button>') +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="open-add-reading">+ Registrar</button>' +
        '</div>' +
      '</div>';

    if (alerts.length) {
      html += '<div class="alert-banner alert-banner-danger" style="margin-bottom:12px;">';
      html += '<span>⚠ <strong>Alerta Fisiológico:</strong> ' + alerts.map(function (a) { return esc(a.message); }).join(' • ') + '</span>';
      html += '</div>';
    }

    var hrVal = latest && latest.hr != null ? latest.hr : '--';
    var spo2Val = latest && latest.spo2 != null ? latest.spo2 : '--';
    var bpVal = latest && (latest.sbp != null || latest.mbp != null || latest.dbp != null)
      ? ((latest.sbp != null ? latest.sbp : '-') + '/' + (latest.dbp != null ? latest.dbp : '-') + ' (' + (latest.mbp != null ? latest.mbp : '-') + ')')
      : '--/--';
    var etco2Val = latest && latest.etco2 != null ? latest.etco2 : '--';
    var rrVal = latest && latest.rr != null ? latest.rr : '--';
    var tempVal = latest && latest.temp != null ? Number(latest.temp).toFixed(1) : '--';

    html +=
      '<div class="vital-grid">' +
        '<div class="vital-tile vital-tile-hr ' + vitalAlertClass('hr', latest && latest.hr) + '"' + vitalAlertAttr('hr', latest && latest.hr) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">FC</span><span class="vital-unit">bpm</span></div>' +
          '<div class="vital-value">' + esc(hrVal) + '</div>' +
          '<div class="vital-range"><span>Ref: ' + (sp.hr ? sp.hr[0] + '-' + sp.hr[1] : '--') + '</span><span>ECG</span></div>' +
        '</div>' +

        '<div class="vital-tile vital-tile-spo2 ' + vitalAlertClass('spo2', latest && latest.spo2) + '"' + vitalAlertAttr('spo2', latest && latest.spo2) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">SpO₂</span><span class="vital-unit">%</span></div>' +
          '<div class="vital-value">' + esc(spo2Val) + '</div>' +
          '<div class="vital-range"><span>Ref: ' + (sp.spo2 ? sp.spo2[0] + '-' + sp.spo2[1] : '95-100') + '</span><span>Oximetria</span></div>' +
        '</div>' +

        '<div class="vital-tile vital-tile-bp ' + vitalAlertClass('mbp', latest && latest.mbp) + '"' + vitalAlertAttr('mbp', latest && latest.mbp) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">PAS/PAD (PAM)</span><span class="vital-unit">mmHg</span></div>' +
          '<div class="vital-value">' + esc(bpVal) + '</div>' +
          '<div class="vital-range"><span>PAM Ref: ' + (sp.mbp ? sp.mbp[0] + '-' + sp.mbp[1] : '--') + '</span><span>PNI/PAI</span></div>' +
        '</div>' +

        '<div class="vital-tile vital-tile-etco2 ' + vitalAlertClass('etco2', latest && latest.etco2) + '"' + vitalAlertAttr('etco2', latest && latest.etco2) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">EtCO₂</span><span class="vital-unit">mmHg</span></div>' +
          '<div class="vital-value">' + esc(etco2Val) + '</div>' +
          '<div class="vital-range"><span>Ref: ' + (sp.etco2 ? sp.etco2[0] + '-' + sp.etco2[1] : '35-45') + '</span><span>Capno</span></div>' +
        '</div>' +

        '<div class="vital-tile vital-tile-rr ' + vitalAlertClass('rr', latest && latest.rr) + '"' + vitalAlertAttr('rr', latest && latest.rr) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">FR</span><span class="vital-unit">mpm</span></div>' +
          '<div class="vital-value">' + esc(rrVal) + '</div>' +
          '<div class="vital-range"><span>Ref: ' + (sp.rr ? sp.rr[0] + '-' + sp.rr[1] : '--') + '</span><span>Resp</span></div>' +
        '</div>' +

        '<div class="vital-tile vital-tile-temp ' + vitalAlertClass('temp', latest && latest.temp) + '"' + vitalAlertAttr('temp', latest && latest.temp) + ' data-action="open-add-reading">' +
          '<div class="vital-tile-header"><span class="vital-label">Temp</span><span class="vital-unit">°C</span></div>' +
          '<div class="vital-value">' + esc(tempVal) + '</div>' +
          '<div class="vital-range"><span>Ref: ' + (sp.temp ? sp.temp[0] + '-' + sp.temp[1] : '--') + '</span><span>Esof/Retal</span></div>' +
        '</div>' +
      '</div>';

    // NOVO: Painel de Infusões Ativas — Ajuste Fino na Bomba durante a cirurgia!
    if (infusions.length) {
      html += '<div class="card card-compact" style="border-color:rgba(20,184,166,0.35);">';
      html += '<div class="card-header"><span class="card-title">Infusões Ativas (Ajuste Fino na Bomba)</span><span class="card-subtitle">Registra alteração no gráfico</span></div>';
      html += '<div style="display:flex;flex-direction:column;gap:8px;">';
      for (var infIdx = 0; infIdx < infusions.length; infIdx++) {
        var infItem = infusions[infIdx];
        var currentPumpRate = (infItem.targetFlowMlH != null && infItem.bagVolumeMl) ? infItem.targetFlowMlH : infItem.rateMlH;
        var rateTxt = currentPumpRate ? ((AV.Calc ? AV.Calc.formatVolume(currentPumpRate) : currentPumpRate) + ' mL/h') : '--';
        html +=
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:var(--radius-md);background:#0F172A;border:1px solid var(--monitor-border);">' +
            '<div style="min-width:0;">' +
              '<div style="font-weight:700;font-size:0.86rem;color:#F8FAFC;">' + esc(infItem.name) + '</div>' +
              '<div style="font-size:0.74rem;color:#94A3B8;">Dose atual: <strong style="color:#2DD4BF;">' + esc(infItem.dose) + ' ' + esc(infItem.unit || '') + '</strong> • Bomba: <strong style="color:#FACC15;">' + esc(rateTxt) + '</strong></div>' +
            '</div>' +
            '<button type="button" class="btn btn-sm btn-primary" data-action="open-adjust-infusion" data-drug-item-id="' + esc(infItem.id) + '">Ajustar Dose</button>' +
          '</div>';
      }
      html += '</div></div>';
    }

    // Gráfico Multiparamétrico em Tempo Real
    var seriesCfg = (AV.Monitor && AV.Monitor.SERIES_CONFIG) ? AV.Monitor.SERIES_CONFIG : {};
    var seriesOrder = (AV.Monitor && AV.Monitor.SERIES_ORDER) ? AV.Monitor.SERIES_ORDER : [];
    var vis = visibleSeries || {};

    var prefs = chartPrefs || { yScaleMode: 'auto', showValues: 'latest', expanded: false };
    var yScaleLabel = prefs.yScaleMode === 'fixed220' ? 'Escala: 0–220' : 'Escala: Auto (10/20)';
    var valLabel = prefs.showValues === 'all' ? 'Números: Todos' : (prefs.showValues === 'none' ? 'Números: Off' : 'Números: Último');

    html +=
      '<div class="chart-wrapper' + (prefs.expanded ? ' chart-expanded' : '') + '" id="monitor-chart-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;flex-wrap:wrap;">' +
          '<strong style="font-size:0.9rem;color:var(--monitor-text);">Gráfico Multiparamétrico</strong>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-action="toggle-chart-scale" style="min-height:30px;padding:3px 9px;font-size:0.72rem;">' + esc(yScaleLabel) + '</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-action="cycle-chart-values" style="min-height:30px;padding:3px 9px;font-size:0.72rem;">' + esc(valLabel) + '</button>' +
            '<button type="button" class="btn btn-sm btn-primary" data-action="toggle-chart-expand" style="min-height:30px;padding:3px 9px;font-size:0.72rem;">' + (prefs.expanded ? '✕ Reduzir' : '⛶ Expandir') + '</button>' +
          '</div>' +
        '</div>' +
        '<canvas id="live-monitor-canvas"></canvas>' +
        '<div class="chart-legend">';

    for (var s = 0; s < seriesOrder.length; s++) {
      var sk = seriesOrder[s];
      var scfg = seriesCfg[sk];
      if (!scfg) continue;
      var activeS = vis[sk] !== false;
      html +=
        '<button type="button" class="chip ' + (activeS ? 'active' : '') + '" data-action="toggle-series" data-series="' + esc(sk) + '" style="min-height:30px;padding:4px 10px;font-size:0.74rem;">' +
          '<span class="chart-legend-dot" style="background:' + esc(scfg.colorDark) + ';"></span>' +
          esc(scfg.label) +
        '</button>';
    }
    html += '</div></div>';

    // Barra de Ações Rápidas de Eventos Cirúrgicos
    html +=
      '<div class="card">' +
        '<div class="card-header"><span class="card-title">Eventos Cirúrgicos Rápidos</span><button type="button" class="btn btn-sm btn-outline" data-action="open-add-event">+ Evento Personalizado</button></div>' +
        '<div class="quick-actions-bar">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="mpa" data-evt-label="MPA aplicada">💉 MPA</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="inducao" data-evt-label="Indução anestésica">💤 Indução</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="intubacao" data-evt-label="Intubação orotraqueal">🫁 Intubação</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="incisao" data-evt-label="Incisão cirúrgica">🔪 Incisão</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="bolus" data-evt-label="Bólus analgésico / prova de carga">💧 Bólus</button>' +
          '<button type="button" class="btn btn-sm btn-warning" data-action="quick-event" data-evt-type="intercorrencia" data-evt-label="Intercorrência registrada">⚠ Intercorrência</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="quick-event" data-evt-type="extubacao" data-evt-label="Extubação tranquila">✨ Extubação</button>' +
        '</div>' +
      '</div>';

    // Histórico Cronológico de Leituras & Eventos
    html += '<div class="card">';
    html += '<div class="card-header"><span class="card-title">Registro Cronológico (' + readings.length + ' leituras, ' + events.length + ' eventos)</span><button type="button" class="btn btn-sm btn-primary" data-action="open-add-reading">+ Nova Leitura</button></div>';

    if (!readings.length && !events.length) {
      html += '<div style="text-align:center;padding:16px;color:var(--monitor-text-muted);font-size:0.84rem;">Toque em <strong>+ Registrar</strong> ou em qualquer painel vital acima para lançar os parâmetros do paciente.</div>';
    } else {
      if (readings.length) {
        html += '<div style="overflow-x:auto;margin-bottom:12px;">';
        html += '<table style="width:100%;border-collapse:collapse;font-size:0.78rem;text-align:center;">';
        html += '<thead><tr style="border-bottom:1px solid var(--monitor-border);color:var(--monitor-text-muted);">' +
          '<th style="padding:6px 4px;">Hora</th><th>Min</th><th>FC</th><th>FR</th><th>PA (S/M/D)</th><th>SpO₂</th><th>EtCO₂</th><th>T°C</th><th>Plano</th><th></th>' +
          '</tr></thead><tbody>';
        for (var r = readings.length - 1; r >= 0; r--) {
          var row = readings[r];
          var paTxt = (row.sbp != null ? row.sbp : '-') + '/' + (row.mbp != null ? row.mbp : '-') + '/' + (row.dbp != null ? row.dbp : '-');
          html +=
            '<tr style="border-bottom:1px solid var(--monitor-border);">' +
              '<td style="padding:7px 4px;font-weight:700;">' + esc(row.time || '--') + '</td>' +
              '<td>' + esc(row.elapsedMin != null ? row.elapsedMin + "'" : '-') + '</td>' +
              '<td style="color:var(--vital-hr);font-weight:700;">' + esc(row.hr != null ? row.hr : '-') + '</td>' +
              '<td style="color:var(--vital-rr);">' + esc(row.rr != null ? row.rr : '-') + '</td>' +
              '<td style="color:var(--vital-bp);">' + esc(paTxt) + '</td>' +
              '<td style="color:var(--vital-spo2);">' + esc(row.spo2 != null ? row.spo2 + '%' : '-') + '</td>' +
              '<td style="color:var(--vital-etco2);">' + esc(row.etco2 != null ? row.etco2 : '-') + '</td>' +
              '<td style="color:var(--vital-temp);">' + esc(row.temp != null ? Number(row.temp).toFixed(1) : '-') + '</td>' +
              '<td>' + esc(row.plane || '-') + '</td>' +
              '<td><button type="button" class="btn btn-sm btn-ghost" style="color:#F87171;padding:2px 6px;min-height:28px;" data-action="del-reading" data-reading-id="' + esc(row.id) + '">✕</button></td>' +
            '</tr>';
        }
        html += '</tbody></table></div>';
      }

      if (events.length) {
        html += '<ul class="timeline-list">';
        for (var e = events.length - 1; e >= 0; e--) {
          var ev = events[e];
          var isAlertEv = ev.type === 'intercorrencia';
          var isInfEv = ev.type === 'ajuste_infusao';
          html +=
            '<li class="timeline-item ' + (isAlertEv ? 'is-alert' : 'is-drug') + '">' +
              '<span class="timeline-dot" style="' + (isInfEv ? 'background:#2DD4BF;' : '') + '"></span>' +
              '<div class="timeline-header">' +
                '<span class="timeline-time">' + esc(ev.time || '--') + (ev.elapsedMin != null ? (' (' + ev.elapsedMin + "')") : '') + '</span>' +
                '<button type="button" class="btn btn-sm btn-ghost" style="color:#F87171;padding:0 6px;min-height:24px;" data-action="del-event" data-event-id="' + esc(ev.id) + '">✕</button>' +
              '</div>' +
              '<div class="timeline-title">' + esc(ev.type ? ev.type.replace('_', ' ').toUpperCase() : 'EVENTO') + '</div>' +
              '<div class="timeline-details">' + esc(ev.description || ev.label || '') + '</div>' +
            '</li>';
        }
        html += '</ul>';
      }
    }
    html += '</div>';

    return html;
  }

  // =========================================================================
  // ABA 5: EXPORTAÇÃO (PDF / DOCX) & FARMÁCIA PERSONALIZADA
  // =========================================================================
  function renderExportarTab(activeCase, allDrugs, settings, chartPreviewUrl) {
    var html = '';
    html +=
      '<div class="section-header">' +
        '<div>' +
          '<h1 class="section-title">Exportar & Farmácia</h1>' +
          '<p class="section-subtitle">Gere PDF ou Word (.docx) offline com tabelas e gráfico</p>' +
        '</div>' +
      '</div>';

    if (activeCase) {
      var p = activeCase.patient || {};
      var rec = activeCase.recovery || {};
      var readingsCount = Array.isArray(activeCase.monitoring) ? activeCase.monitoring.length : 0;

      html +=
        '<div class="card">' +
          '<div class="card-header"><span class="card-title">Recuperação & Pós-Operatório</span><span class="asa-badge ' + getAsaBadgeClass(p.asaClass, p.asaEmergency) + '">' + esc(getAsaLabel(p.asaClass, p.asaEmergency)) + '</span></div>' +
          '<div class="input-row">' +
            '<div class="form-group"><label class="form-label">Hora Extubação</label><input type="text" class="form-control" data-recovery-field="extubationTime" value="' + esc(rec.extubationTime || '') + '" placeholder="Ex: 10:25" /></div>' +
            '<div class="form-group"><label class="form-label">Qualidade da Recuperação</label>' +
              '<select class="form-select" data-recovery-field="recoveryQuality">' +
                '<option value=""' + (!rec.recoveryQuality ? ' selected' : '') + '>Selecionar...</option>' +
                '<option value="Tranquila"' + (rec.recoveryQuality === 'Tranquila' ? ' selected' : '') + '>Tranquila</option>' +
                '<option value="Moderada / Leve agitação"' + (rec.recoveryQuality === 'Moderada / Leve agitação' ? ' selected' : '') + '>Moderada / Leve agitação</option>' +
                '<option value="Disfórica / Agitada"' + (rec.recoveryQuality === 'Disfórica / Agitada' ? ' selected' : '') + '>Disfórica / Agitada</option>' +
                '<option value="Prolongada"' + (rec.recoveryQuality === 'Prolongada' ? ' selected' : '') + '>Prolongada</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">Analgesia Pós-Operatória</label><input type="text" class="form-control" data-recovery-field="postOpAnalgesia" value="' + esc(rec.postOpAnalgesia || '') + '" placeholder="Ex: Dipirona 25 mg/kg IV q8h + Meloxicam 0,1 mg/kg..." /></div>' +
          '<div class="form-group"><label class="form-label">Observações Finais & Recomendações</label><textarea class="form-textarea" data-recovery-field="dischargeNotes" placeholder="Aquecimento, retorno de reflexos, recomendações para internação/alta...">' + esc(rec.dischargeNotes || '') + '</textarea></div>' +
        '</div>';

      html +=
        '<div class="card">' +
          '<div class="card-header">' +
            '<div><span class="card-title">Gerar Prontuário Estilizado</span><div class="card-subtitle">' + esc(p.name || 'Paciente') + ' • ' + readingsCount + ' pontos no gráfico</div></div>' +
          '</div>' +
          (chartPreviewUrl ? ('<div style="margin-bottom:12px;border:1px solid var(--border-color);border-radius:var(--radius-md);overflow:hidden;background:#fff;"><img src="' + chartPreviewUrl + '" alt="Prévia do gráfico anestésico" style="width:100%;display:block;" /></div>') : '') +
          '<div style="display:grid;grid-template-columns:1fr;gap:10px;">' +
            '<button type="button" class="btn btn-primary btn-lg btn-block" data-action="export-pdf">📄 Baixar Prontuário em PDF (.pdf)</button>' +
            '<button type="button" class="btn btn-secondary btn-lg btn-block" data-action="export-docx">📝 Baixar Documento Word (.docx)</button>' +
            '<button type="button" class="btn btn-outline btn-block" data-action="print-case">🖨 Imprimir / Salvar PDF do Sistema</button>' +
          '</div>' +
          '<p class="form-hint" style="margin-top:8px;">Tanto o PDF quanto o DOCX são gerados localmente no seu celular, sem precisar de internet, já com tabelas coloridas, protocolo completo e gráfico incluído.</p>' +
        '</div>';
    }

    var drugs = allDrugs || [];
    var customCount = drugs.filter(function (d) { return d.isCustom || d.isModified; }).length;
    html +=
      '<div class="card">' +
        '<div class="card-header">' +
          '<div><span class="card-title">Minha Farmácia (' + drugs.length + ' fármacos)</span><div class="card-subtitle">' + customCount + ' personalizados • Adicione ou edite suas medicações</div></div>' +
          '<button type="button" class="btn btn-sm btn-primary" data-action="open-add-pharmacy-drug">+ Fármaco</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
          '<button type="button" class="btn btn-sm btn-outline" data-action="export-drugs-json">Exportar Base JSON</button>' +
          '<button type="button" class="btn btn-sm btn-outline" data-action="trigger-import-drugs">Importar Base JSON</button>' +
          '<input type="file" id="import-drugs-file" accept=".json,application/json" style="display:none;" />' +
        '</div>' +
        '<div style="max-height:280px;overflow-y:auto;border:1px solid var(--border-color);border-radius:var(--radius-md);">';

    for (var i = 0; i < drugs.length; i++) {
      var d = drugs[i];
      html +=
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid var(--border-color);gap:8px;">' +
          '<div>' +
            '<div style="font-weight:700;font-size:0.86rem;">' + esc(d.name) + (d.isCustom ? ' <span style="color:var(--color-primary);font-size:0.7rem;">(Custom)</span>' : '') + '</div>' +
            '<div style="font-size:0.74rem;color:var(--text-muted);">' + esc(String(d.category || '').toUpperCase()) + ' • ' + (d.concentrationMgMl ? (esc(d.concentrationMgMl) + ' mg/mL') : esc(d.defaultUnit)) + ' • Faixa: ' + esc(d.doseRangeText || '--') + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:4px;">' +
            '<button type="button" class="btn btn-sm btn-ghost" data-action="edit-pharmacy-drug" data-drug-id="' + esc(d.id) + '">✎</button>' +
            (d.isCustom ? ('<button type="button" class="btn btn-sm btn-ghost" style="color:var(--color-danger);" data-action="del-pharmacy-drug" data-drug-id="' + esc(d.id) + '">✕</button>') : '') +
          '</div>' +
        '</div>';
    }
    html += '</div></div>';

    html +=
      '<div class="card">' +
        '<div class="card-header"><span class="card-title">Backup Completo & Perfil</span><span class="card-subtitle">' + esc(settings.anesthetistName || 'Configurar nome/CRMV') + '</span></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-action="open-settings">⚙ Perfil Anestesista</button>' +
          '<button type="button" class="btn btn-sm btn-outline" data-action="export-backup">⬇ Backup Completo</button>' +
          '<button type="button" class="btn btn-sm btn-outline" data-action="trigger-import-backup">⬆ Restaurar Backup</button>' +
          '<input type="file" id="import-backup-file" accept=".json,application/json" style="display:none;" />' +
        '</div>' +
      '</div>';

    return html;
  }

  AV.Views = {
    esc: esc,
    getAsaBadgeClass: getAsaBadgeClass,
    getAsaLabel: getAsaLabel,
    renderSpeciesOptions: renderSpeciesOptions,
    renderBreedDatalist: renderBreedDatalist,
    renderPatientBanner: renderPatientBanner,
    renderPacientesTab: renderPacientesTab,
    renderPreAnestesicoTab: renderPreAnestesicoTab,
    renderFarmacosTab: renderFarmacosTab,
    renderMonitorTab: renderMonitorTab,
    renderExportarTab: renderExportarTab
  };
})(window);
