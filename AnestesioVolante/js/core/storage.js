/**
 * AnestesioVolante - Persistência Offline em localStorage
 * Gerencia casos anestésicos, bulário personalizado, configurações do
 * anestesista volante, backup/restauração JSON e caso demonstrativo.
 *
 * Sem ES modules (compatível com file:// e PWA offline).
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  var KEYS = {
    CASES: 'av_cases',
    ACTIVE_CASE_ID: 'av_active_case_id',
    CUSTOM_DRUGS: 'av_custom_drugs',
    SETTINGS: 'av_settings'
  };

  // Fallback em memória caso localStorage esteja indisponível/bloqueado
  var memoryStore = {};

  function readStorage(key) {
    try {
      if (global.localStorage) {
        return global.localStorage.getItem(key);
      }
    } catch (e) {
      // fallback silencioso
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function writeStorage(key, value) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, value);
        return true;
      }
    } catch (e) {
      // fallback silencioso
    }
    memoryStore[key] = String(value);
    return false;
  }

  function removeStorage(key) {
    try {
      if (global.localStorage) {
        global.localStorage.removeItem(key);
      }
    } catch (e) {
      // fallback silencioso
    }
    delete memoryStore[key];
  }

  function safeParseJSON(raw, fallback) {
    if (!raw || typeof raw !== 'string') return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  // ==================== CONFIGURAÇÕES ====================

  var DEFAULT_SETTINGS = {
    anesthetistName: '',
    crmv: '',
    brandName: 'AnestesioVolante',
    phone: '',
    email: '',
    defaultFluidRate: 5,
    defaultAlarmSound: true
  };

  function getSettings() {
    var stored = safeParseJSON(readStorage(KEYS.SETTINGS), {});
    var merged = {};
    var k;
    for (k in DEFAULT_SETTINGS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) {
        merged[k] = DEFAULT_SETTINGS[k];
      }
    }
    if (stored && typeof stored === 'object') {
      for (k in stored) {
        if (Object.prototype.hasOwnProperty.call(stored, k)) {
          merged[k] = stored[k];
        }
      }
    }
    return merged;
  }

  function saveSettings(partial) {
    var current = getSettings();
    if (partial && typeof partial === 'object') {
      for (var k in partial) {
        if (Object.prototype.hasOwnProperty.call(partial, k)) {
          current[k] = partial[k];
        }
      }
    }
    writeStorage(KEYS.SETTINGS, JSON.stringify(current));
    return current;
  }

  // ==================== CASOS ANESTÉSICOS ====================

  function createEmptyCase(overrides) {
    var now = new Date().toISOString();
    var settings = getSettings();
    var base = {
      id: generateId('case'),
      createdAt: now,
      updatedAt: now,
      status: 'planejamento',
      patient: {
        name: '',
        species: 'canino',
        breed: '',
        age: '',
        sex: '',
        weightKg: 10,
        tutorName: '',
        clinicName: '',
        veterinarian: '',
        procedure: '',
        asaClass: 'ASA I',
        asaEmergency: false,
        comorbidities: [],
        preAnestheticNotes: '',
        fastingHours: '8',
        baselineVitals: {
          hr: '',
          rr: '',
          sbp: '',
          mbp: '',
          dbp: '',
          temp: '',
          spo2: '',
          mucosa: 'Normocorada',
          tpc: '1-2s'
        }
      },
      protocol: {
        mpa: [],
        inducao: [],
        infusao: [],
        manutencao: []
      },
      fluids: {
        solution: 'Ringer com Lactato',
        rateMlKgH: Number(settings.defaultFluidRate) || 5,
        rateMlH: (Number(settings.defaultFluidRate) || 5) * 10
      },
      monitoring: [],
      events: [],
      recovery: {
        extubationTime: '',
        recoveryQuality: '',
        postOpAnalgesia: '',
        dischargeNotes: ''
      }
    };

    if (overrides && typeof overrides === 'object') {
      for (var key in overrides) {
        if (Object.prototype.hasOwnProperty.call(overrides, key)) {
          if (key === 'patient' && typeof overrides.patient === 'object') {
            for (var pk in overrides.patient) {
              if (Object.prototype.hasOwnProperty.call(overrides.patient, pk)) {
                base.patient[pk] = overrides.patient[pk];
              }
            }
          } else {
            base[key] = overrides[key];
          }
        }
      }
    }
    return base;
  }

  function getCases() {
    var list = safeParseJSON(readStorage(KEYS.CASES), []);
    return Array.isArray(list) ? list : [];
  }

  function saveCase(caseObj) {
    if (!caseObj || typeof caseObj !== 'object') return null;
    var cases = getCases();
    var now = new Date().toISOString();
    var copy = deepClone(caseObj);

    if (!copy.id) copy.id = generateId('case');
    if (!copy.createdAt) copy.createdAt = now;
    copy.updatedAt = now;

    var idx = -1;
    for (var i = 0; i < cases.length; i++) {
      if (cases[i].id === copy.id) {
        idx = i;
        break;
      }
    }

    if (idx >= 0) {
      cases[idx] = copy;
    } else {
      cases.unshift(copy);
    }

    writeStorage(KEYS.CASES, JSON.stringify(cases));
    return copy;
  }

  function deleteCase(id) {
    var cases = getCases();
    var filtered = [];
    for (var i = 0; i < cases.length; i++) {
      if (cases[i].id !== id) {
        filtered.push(cases[i]);
      }
    }
    writeStorage(KEYS.CASES, JSON.stringify(filtered));

    if (getActiveCaseId() === id) {
      if (filtered.length > 0) {
        setActiveCaseId(filtered[0].id);
      } else {
        removeStorage(KEYS.ACTIVE_CASE_ID);
      }
    }
    return filtered;
  }

  function duplicateCase(id) {
    var cases = getCases();
    var found = null;
    for (var i = 0; i < cases.length; i++) {
      if (cases[i].id === id) {
        found = cases[i];
        break;
      }
    }
    if (!found) return null;

    var now = new Date().toISOString();
    var clone = deepClone(found);
    clone.id = generateId('case');
    clone.createdAt = now;
    clone.updatedAt = now;
    if (clone.patient) {
      clone.patient.name = (clone.patient.name || 'Paciente') + ' (Cópia)';
    }
    return saveCase(clone);
  }

  function getActiveCaseId() {
    return readStorage(KEYS.ACTIVE_CASE_ID) || null;
  }

  function setActiveCaseId(id) {
    if (!id) {
      removeStorage(KEYS.ACTIVE_CASE_ID);
      return null;
    }
    writeStorage(KEYS.ACTIVE_CASE_ID, String(id));
    return String(id);
  }

  function getActiveCase() {
    var activeId = getActiveCaseId();
    var cases = getCases();
    if (activeId) {
      for (var i = 0; i < cases.length; i++) {
        if (cases[i].id === activeId) return cases[i];
      }
    }
    if (cases.length > 0) {
      setActiveCaseId(cases[0].id);
      return cases[0];
    }
    return null;
  }

  // ==================== FARMÁCIA / BULÁRIO PERSONALIZADO ====================

  function getCustomDrugs() {
    var list = safeParseJSON(readStorage(KEYS.CUSTOM_DRUGS), []);
    return Array.isArray(list) ? list : [];
  }

  function getAllDrugs() {
    var defaults = (AV.DB && Array.isArray(AV.DB.DEFAULT_DRUGS)) ? AV.DB.DEFAULT_DRUGS : [];
    var customs = getCustomDrugs();

    var customById = {};
    var extraCustoms = [];
    var i;

    for (i = 0; i < customs.length; i++) {
      var cd = customs[i];
      if (cd && cd.id) {
        customById[cd.id] = cd;
      }
    }

    var merged = [];
    var seenIds = {};

    for (i = 0; i < defaults.length; i++) {
      var def = defaults[i];
      if (Object.prototype.hasOwnProperty.call(customById, def.id)) {
        var overridden = deepClone(customById[def.id]);
        overridden.isDefault = true;
        overridden.isModified = true;
        merged.push(overridden);
      } else {
        merged.push(deepClone(def));
      }
      seenIds[def.id] = true;
    }

    for (i = 0; i < customs.length; i++) {
      var item = customs[i];
      if (item && item.id && !seenIds[item.id]) {
        var added = deepClone(item);
        added.isCustom = true;
        merged.push(added);
        seenIds[item.id] = true;
      }
    }

    return merged;
  }

  function saveCustomDrug(drug) {
    if (!drug || typeof drug !== 'object') return null;
    var customs = getCustomDrugs();
    var copy = deepClone(drug);

    if (!copy.id) {
      copy.id = generateId('drug');
    }
    if (copy.concentrationMgMl !== undefined) {
      copy.concentrationMgMl = Number(copy.concentrationMgMl) || 0;
    }
    copy.isCustom = true;

    var idx = -1;
    for (var i = 0; i < customs.length; i++) {
      if (customs[i].id === copy.id) {
        idx = i;
        break;
      }
    }

    if (idx >= 0) {
      customs[idx] = copy;
    } else {
      customs.push(copy);
    }

    writeStorage(KEYS.CUSTOM_DRUGS, JSON.stringify(customs));
    return copy;
  }

  function deleteCustomDrug(id) {
    var customs = getCustomDrugs();
    var filtered = [];
    for (var i = 0; i < customs.length; i++) {
      if (customs[i].id !== id) {
        filtered.push(customs[i]);
      }
    }
    writeStorage(KEYS.CUSTOM_DRUGS, JSON.stringify(filtered));
    return getAllDrugs();
  }

  function exportDrugsJSON(onlyCustom) {
    var data = onlyCustom ? getCustomDrugs() : getAllDrugs();
    return JSON.stringify({
      app: 'AnestesioVolante',
      type: 'pharmacy_drugs',
      version: 1,
      exportedAt: new Date().toISOString(),
      drugs: data
    }, null, 2);
  }

  function importDrugsJSON(jsonInput) {
    var parsed = typeof jsonInput === 'string' ? safeParseJSON(jsonInput, null) : jsonInput;
    var list = null;

    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && Array.isArray(parsed.drugs)) {
      list = parsed.drugs;
    } else if (parsed && Array.isArray(parsed.customDrugs)) {
      list = parsed.customDrugs;
    }

    if (!list) {
      throw new Error('Formato de JSON de fármacos inválido.');
    }

    var count = 0;
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (d && typeof d === 'object' && d.name) {
        saveCustomDrug(d);
        count++;
      }
    }
    return count;
  }

  function resetDrugsToDefault() {
    removeStorage(KEYS.CUSTOM_DRUGS);
    return getAllDrugs();
  }

  // ==================== BACKUP COMPLETO DO APP ====================

  function exportAllBackupJSON() {
    var payload = {
      app: 'AnestesioVolante',
      type: 'full_backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        cases: getCases(),
        activeCaseId: getActiveCaseId(),
        customDrugs: getCustomDrugs(),
        settings: getSettings()
      }
    };
    return JSON.stringify(payload, null, 2);
  }

  function importAllBackupJSON(jsonInput) {
    var parsed = typeof jsonInput === 'string' ? safeParseJSON(jsonInput, null) : jsonInput;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Arquivo JSON inválido ou corrompido.');
    }

    var data = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

    var cases = Array.isArray(data.cases) ? data.cases : null;
    var customDrugs = Array.isArray(data.customDrugs) ? data.customDrugs : null;
    var settings = data.settings && typeof data.settings === 'object' ? data.settings : null;

    if (!cases && !customDrugs && !settings) {
      throw new Error('O JSON não contém dados válidos do AnestesioVolante.');
    }

    if (cases) {
      writeStorage(KEYS.CASES, JSON.stringify(cases));
    }
    if (data.activeCaseId) {
      setActiveCaseId(data.activeCaseId);
    } else if (cases && cases.length > 0) {
      setActiveCaseId(cases[0].id);
    }
    if (customDrugs) {
      writeStorage(KEYS.CUSTOM_DRUGS, JSON.stringify(customDrugs));
    }
    if (settings) {
      saveSettings(settings);
    }

    return {
      ok: true,
      casesCount: cases ? cases.length : getCases().length,
      customDrugsCount: customDrugs ? customDrugs.length : getCustomDrugs().length
    };
  }

  // ==================== CASO DEMONSTRATIVO (QA & ONBOARDING) ====================

  function createDemoCase() {
    var demo = createEmptyCase({
      status: 'finalizado',
      patient: {
        name: 'Thor',
        species: 'canino',
        breed: 'SRD',
        age: '4 anos',
        sex: 'Macho Castrado',
        weightKg: 18,
        tutorName: 'Mariana Silva',
        clinicName: 'Clínica Vet Vida',
        veterinarian: 'Dr. Lucas Mendes',
        procedure: 'Osteossíntese de Fêmur Direito',
        asaClass: 'ASA II',
        asaEmergency: false,
        comorbidities: ['trauma'],
        preAnestheticNotes: 'Fratura diafisária fechada de fêmur direito há 18h. Sem sinais de pneumotórax na radiografia torácica. Jejum alimentar 8h, hídrico 2h.',
        fastingHours: '8',
        baselineVitals: {
          hr: 112,
          rr: 28,
          sbp: 132,
          mbp: 96,
          dbp: 78,
          temp: 38.4,
          spo2: 98,
          mucosa: 'Normocorada',
          tpc: '1-2s'
        }
      },
      protocol: {
        mpa: [
          {
            id: generateId('item'),
            drugId: 'metadona',
            name: 'Metadona',
            dose: 0.3,
            unit: 'mg/kg',
            concentrationMgMl: 10,
            route: 'IM',
            totalMg: 5.4,
            volumeMl: 0.54,
            time: '08:30',
            notes: 'Analgesia pré-anestésica'
          },
          {
            id: generateId('item'),
            drugId: 'dexmedetomidina_mpa',
            name: 'Dexmedetomidina',
            dose: 3,
            unit: 'mcg/kg',
            concentrationMgMl: 0.5,
            route: 'IM',
            totalMg: 0.054,
            volumeMl: 0.108,
            time: '08:30',
            notes: 'Sedação sinérgica na mesma seringa'
          }
        ],
        inducao: [
          {
            id: generateId('item'),
            drugId: 'midazolam_inducao',
            name: 'Midazolam (Co-indução)',
            dose: 0.2,
            unit: 'mg/kg',
            concentrationMgMl: 5,
            route: 'IV',
            totalMg: 3.6,
            volumeMl: 0.72,
            time: '08:55',
            notes: 'Co-indução para poupar propofol'
          },
          {
            id: generateId('item'),
            drugId: 'propofol',
            name: 'Propofol',
            dose: 2.5,
            unit: 'mg/kg',
            concentrationMgMl: 10,
            route: 'IV lento',
            totalMg: 45,
            volumeMl: 4.5,
            time: '08:56',
            notes: 'Titulado ao efeito para intubação (sonda nº 8,5)'
          }
        ],
        infusao: [
          {
            id: generateId('item'),
            drugId: 'fentanil_cri',
            name: 'Fentanil (CRI)',
            dose: 5,
            unit: 'mcg/kg/h',
            concentrationMgMl: 0.05,
            mgPerHour: 0.09,
            rateMlH: 1.8,
            bagVolumeMl: 50,
            targetFlowMlH: 10,
            addDrugMl: 9,
            diluentMl: 41,
            notes: 'Bomba de seringa 50 mL a 10 mL/h (9 mL Fentanil + 41 mL SF 0,9%)'
          },
          {
            id: generateId('item'),
            drugId: 'cetamina_cri',
            name: 'Cetamina (CRI)',
            dose: 10,
            unit: 'mcg/kg/min',
            concentrationMgMl: 100,
            mgPerHour: 10.8,
            rateMlH: 0.108,
            bagVolumeMl: 500,
            targetFlowMlH: 90,
            addDrugMl: 0.6,
            diluentMl: 499.4,
            notes: 'Associada na bolsa de Ringer com Lactato (5 mL/kg/h = 90 mL/h)'
          }
        ],
        manutencao: [
          {
            id: generateId('item'),
            drugId: 'isoflurano',
            name: 'Isoflurano',
            dose: 1.2,
            unit: '%',
            concentrationMgMl: 0,
            route: 'Inalatória',
            totalMg: 0,
            volumeMl: 0,
            time: '08:58',
            notes: 'O2 100% 1,0 L/min - circuito circular valvular'
          },
          {
            id: generateId('item'),
            drugId: 'bupivacaina_05',
            name: 'Bupivacaína 0,5% s/v',
            dose: 1,
            unit: 'mg/kg',
            concentrationMgMl: 5,
            route: 'Epidural L7-S1',
            totalMg: 18,
            volumeMl: 3.6,
            time: '09:05',
            notes: 'Bloqueio epidural lombossacro (0,2 mL/kg) com morfina 0,1 mg/kg'
          }
        ]
      },
      fluids: {
        solution: 'Ringer com Lactato',
        rateMlKgH: 5,
        rateMlH: 90
      },
      monitoring: [
        { id: generateId('mon'), time: '09:00', elapsedMin: 0, hr: 84, rr: 14, sbp: 122, mbp: 88, dbp: 71, spo2: 99, etco2: 38, temp: 38.1, vaporizerPct: 1.5, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'Início após intubação' },
        { id: generateId('mon'), time: '09:10', elapsedMin: 10, hr: 78, rr: 12, sbp: 112, mbp: 80, dbp: 64, spo2: 99, etco2: 40, temp: 37.9, vaporizerPct: 1.3, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'Pós-epidural, início cirúrgico' },
        { id: generateId('mon'), time: '09:20', elapsedMin: 20, hr: 74, rr: 12, sbp: 92, mbp: 63, dbp: 50, spo2: 98, etco2: 42, temp: 37.8, vaporizerPct: 1.3, o2LMin: 1.0, fluidMlH: 90, plane: 'Profundo', notes: 'PAM 63 mmHg -> reduzido Iso para 1,0% e prova de carga 5 mL/kg' },
        { id: generateId('mon'), time: '09:30', elapsedMin: 30, hr: 82, rr: 14, sbp: 108, mbp: 76, dbp: 60, spo2: 99, etco2: 41, temp: 37.7, vaporizerPct: 1.0, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'PAM normalizada após ajuste' },
        { id: generateId('mon'), time: '09:40', elapsedMin: 40, hr: 86, rr: 14, sbp: 114, mbp: 82, dbp: 66, spo2: 99, etco2: 39, temp: 37.6, vaporizerPct: 1.0, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'Redução de fratura estável' },
        { id: generateId('mon'), time: '09:50', elapsedMin: 50, hr: 84, rr: 13, sbp: 110, mbp: 79, dbp: 63, spo2: 99, etco2: 40, temp: 37.5, vaporizerPct: 1.0, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'Fixação da placa óssea' },
        { id: generateId('mon'), time: '10:00', elapsedMin: 60, hr: 88, rr: 15, sbp: 116, mbp: 84, dbp: 68, spo2: 99, etco2: 38, temp: 37.5, vaporizerPct: 0.8, o2LMin: 1.0, fluidMlH: 90, plane: 'Adequado', notes: 'Início de síntese muscular' },
        { id: generateId('mon'), time: '10:10', elapsedMin: 70, hr: 94, rr: 18, sbp: 120, mbp: 86, dbp: 70, spo2: 98, etco2: 37, temp: 37.4, vaporizerPct: 0.0, o2LMin: 1.5, fluidMlH: 54, plane: 'Superficial', notes: 'Desligado vaporizador, mantendo O2' }
      ],
      events: [
        { id: generateId('evt'), time: '08:30', type: 'mpa', description: 'MPA aplicada IM (Metadona + Dexmedetomidina). Sedação satisfatória em 15 min.' },
        { id: generateId('evt'), time: '08:56', type: 'inducao', description: 'Indução IV suave, intubação orotraqueal sem intercorrências (tubo 8,5).' },
        { id: generateId('evt'), time: '09:05', type: 'bloqueio', description: 'Bloqueio epidural lombossacro (Bupivacaína 0,5% + Morfina).' },
        { id: generateId('evt'), time: '09:20', type: 'intercorrencia', description: 'Hipotensão leve (PAM 63 mmHg); reduzido Isoflurano para 1,0% e bolus RL 90 mL IV.' },
        { id: generateId('evt'), time: '10:10', type: 'fim_cirurgia', description: 'Término da sutura de pele. Desligado Isoflurano e CRI de Fentanil.' },
        { id: generateId('evt'), time: '10:22', type: 'extubacao', description: 'Extubação tranquila após retorno do reflexo de deglutição.' }
      ],
      recovery: {
        extubationTime: '10:22',
        recoveryQuality: 'Tranquila',
        postOpAnalgesia: 'Dipirona 25 mg/kg IV q8h + Meloxicam 0,1 mg/kg SC SID + Metadona 0,2 mg/kg IM se escore de dor >= 5.',
        dischargeNotes: 'Paciente aquecido em colchão térmico até 38,0 °C, mucosas normocoradas, sem vocalização ou disforia.'
      }
    });

    saveCase(demo);
    setActiveCaseId(demo.id);
    return demo;
  }

  function seedDemoCaseIfEmpty() {
    var existing = getCases();
    if (existing.length === 0) {
      return createDemoCase();
    }
    return null;
  }

  /**
   * Dispara download/salvamento compatível tanto com navegador comum quanto
   * com APK Android nativo via Capacitor (Filesystem + Share).
   */
  function downloadBlob(blob, filename) {
    if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function' && global.Capacitor.isNativePlatform()) {
      var plugins = global.Capacitor.Plugins || {};
      if (plugins.Filesystem && plugins.Share) {
        var reader = new FileReader();
        reader.onloadend = function () {
          var dataUrl = String(reader.result || '');
          var commaIdx = dataUrl.indexOf(',');
          var b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          plugins.Filesystem.writeFile({
            path: filename,
            data: b64,
            directory: 'CACHE'
          }).then(function (res) {
            return plugins.Share.share({
              title: filename,
              url: res.uri,
              dialogTitle: 'Salvar ou enviar ' + filename
            });
          }).catch(function (err) {
            if (AV.App && AV.App.showToast) {
              AV.App.showToast('Erro ao salvar: ' + (err && err.message ? err.message : err), 'error');
            }
          });
        };
        reader.readAsDataURL(blob);
        return;
      }
    }

    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1500);
  }

  AV.downloadBlob = downloadBlob;

  AV.Storage = {
    KEYS: KEYS,
    // Casos
    getCases: getCases,
    saveCase: saveCase,
    deleteCase: deleteCase,
    duplicateCase: duplicateCase,
    getActiveCase: getActiveCase,
    getActiveCaseId: getActiveCaseId,
    setActiveCaseId: setActiveCaseId,
    createEmptyCase: createEmptyCase,
    // Farmácia / Fármacos
    getAllDrugs: getAllDrugs,
    getCustomDrugs: getCustomDrugs,
    saveCustomDrug: saveCustomDrug,
    deleteCustomDrug: deleteCustomDrug,
    importDrugsJSON: importDrugsJSON,
    exportDrugsJSON: exportDrugsJSON,
    resetDrugsToDefault: resetDrugsToDefault,
    // Configurações
    getSettings: getSettings,
    saveSettings: saveSettings,
    // Backup completo
    exportAllBackupJSON: exportAllBackupJSON,
    importAllBackupJSON: importAllBackupJSON,
    // Demonstração / QA
    createDemoCase: createDemoCase,
    seedDemoCaseIfEmpty: seedDemoCaseIfEmpty
  };
})(typeof window !== 'undefined' ? window : this);
