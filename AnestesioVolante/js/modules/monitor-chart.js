/* AnestesioVolante — Módulo de Monitoramento Transoperatório & Gráfico Multiparamétrico
 * 100% offline, HTML5 <canvas> puro (zero dependências externas), HiDPI/Retina ready.
 * Anexado em window.AV.Monitor (sem ES modules).
 */
(function (global) {
  'use strict';

  var AV = (global.AV = global.AV || {});

  /* =========================================================================
   * 1. CONFIGURAÇÕES DE SÉRIES, EVENTOS, TEMAS E FAIXAS FISIOLÓGICAS
   * ========================================================================= */

  var SERIES_ORDER = ['hr', 'sbp', 'mbp', 'dbp', 'spo2', 'etco2', 'rr', 'temp'];

  var SERIES_CONFIG = {
    hr: {
      key: 'hr',
      label: 'FC',
      fullLabel: 'Frequência Cardíaca',
      unit: 'bpm',
      colorDark: '#22C55E',
      colorLight: '#16A34A',
      axis: 'left',
      dash: [],
      marker: 'circle',
      lineWidth: 2.4,
      decimals: 0
    },
    sbp: {
      key: 'sbp',
      label: 'PAS',
      fullLabel: 'PA Sistólica',
      unit: 'mmHg',
      colorDark: '#F43F5E',
      colorLight: '#E11D48',
      axis: 'left',
      dash: [],
      marker: 'triangleUp',
      lineWidth: 2.0,
      decimals: 0
    },
    mbp: {
      key: 'mbp',
      label: 'PAM',
      fullLabel: 'PA Média',
      unit: 'mmHg',
      colorDark: '#FB7185',
      colorLight: '#BE123C',
      axis: 'left',
      dash: [7, 4],
      marker: 'diamond',
      lineWidth: 2.2,
      decimals: 0
    },
    dbp: {
      key: 'dbp',
      label: 'PAD',
      fullLabel: 'PA Diastólica',
      unit: 'mmHg',
      colorDark: '#FDA4AF',
      colorLight: '#DB2777',
      axis: 'left',
      dash: [2, 3],
      marker: 'triangleDown',
      lineWidth: 1.9,
      decimals: 0
    },
    spo2: {
      key: 'spo2',
      label: 'SpO₂',
      fullLabel: 'Saturação de O₂',
      unit: '%',
      colorDark: '#38BDF8',
      colorLight: '#0284C7',
      axis: 'left',
      dash: [],
      marker: 'square',
      lineWidth: 2.2,
      decimals: 0
    },
    etco2: {
      key: 'etco2',
      label: 'EtCO₂',
      fullLabel: 'Capnografia',
      unit: 'mmHg',
      colorDark: '#FACC15',
      colorLight: '#CA8A04',
      axis: 'left',
      dash: [],
      marker: 'pentagon',
      lineWidth: 2.2,
      decimals: 0
    },
    rr: {
      key: 'rr',
      label: 'FR',
      fullLabel: 'Frequência Respiratória',
      unit: 'mpm',
      colorDark: '#A78BFA',
      colorLight: '#7C3AED',
      axis: 'left',
      dash: [],
      marker: 'ring',
      lineWidth: 2.0,
      decimals: 0
    },
    temp: {
      key: 'temp',
      label: 'Temp',
      fullLabel: 'Temperatura',
      unit: '°C',
      colorDark: '#FB923C',
      colorLight: '#EA580C',
      axis: 'right',
      dash: [],
      marker: 'cross',
      lineWidth: 2.2,
      decimals: 1
    }
  };

  var EVENT_STYLES = {
    mpa: { short: 'MPA', colorDark: '#818CF8', colorLight: '#4F46E5' },
    inducao: { short: 'Indução', colorDark: '#38BDF8', colorLight: '#0284C7' },
    intubacao: { short: 'Intubação', colorDark: '#2DD4BF', colorLight: '#0D9488' },
    bloqueio: { short: 'Bloqueio', colorDark: '#60A5FA', colorLight: '#2563EB' },
    incisao: { short: 'Incisão', colorDark: '#FBBF24', colorLight: '#D97706' },
    bolus: { short: 'Bólus', colorDark: '#34D399', colorLight: '#059669' },
    ajuste_infusao: { short: 'Infusão', colorDark: '#2DD4BF', colorLight: '#0F766E' },
    intercorrencia: { short: 'Intercorrência', colorDark: '#F87171', colorLight: '#DC2626' },
    fim_cirurgia: { short: 'Fim Cir.', colorDark: '#94A3B8', colorLight: '#475569' },
    extubacao: { short: 'Extubação', colorDark: '#C084FC', colorLight: '#7E22CE' },
    default: { short: 'Evento', colorDark: '#94A3B8', colorLight: '#475569' }
  };

  var THEMES = {
    dark: {
      bg: '#0B1220',
      plotBg: '#0F172A',
      border: '#1E293B',
      grid: 'rgba(148, 163, 184, 0.14)',
      gridMajor: 'rgba(148, 163, 184, 0.24)',
      axisLine: 'rgba(148, 163, 184, 0.35)',
      textPrimary: '#F1F5F9',
      textSecondary: '#94A3B8',
      textMuted: '#64748B',
      highlightBand: 'rgba(34, 197, 94, 0.06)',
      highlightBorder: 'rgba(34, 197, 94, 0.18)',
      crosshair: 'rgba(226, 232, 240, 0.45)',
      tooltipBg: 'rgba(15, 23, 42, 0.96)',
      tooltipBorder: 'rgba(148, 163, 184, 0.35)',
      tooltipShadow: 'rgba(0, 0, 0, 0.45)',
      markerStroke: '#0B1220',
      tempAxisDark: '#FB923C',
      tempAxisLight: '#EA580C',
      emptyIconBg: 'rgba(148, 163, 184, 0.10)'
    },
    light: {
      bg: '#FFFFFF',
      plotBg: '#F8FAFC',
      border: '#CBD5E1',
      grid: 'rgba(148, 163, 184, 0.25)',
      gridMajor: 'rgba(100, 116, 139, 0.32)',
      axisLine: '#94A3B8',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#64748B',
      highlightBand: 'rgba(22, 163, 74, 0.07)',
      highlightBorder: 'rgba(22, 163, 74, 0.22)',
      crosshair: 'rgba(15, 23, 42, 0.45)',
      tooltipBg: 'rgba(255, 255, 255, 0.97)',
      tooltipBorder: '#CBD5E1',
      tooltipShadow: 'rgba(15, 23, 42, 0.16)',
      markerStroke: '#FFFFFF',
      tempAxisDark: '#EA580C',
      tempAxisLight: '#EA580C',
      emptyIconBg: 'rgba(148, 163, 184, 0.14)'
    }
  };

  /* Faixas fisiológicas transoperatórias de fallback (caso AV.DB.SPECIES_RANGES não esteja carregado) */
  var DEFAULT_SPECIES_RANGES = {
    canino: {
      hr: { min: 60, max: 140, critMin: 45, critMax: 180 },
      rr: { min: 8, max: 24, critMin: 5, critMax: 40 },
      sbp: { min: 90, max: 140, critMin: 75, critMax: 190 },
      mbp: { min: 65, max: 100, critMin: 55, critMax: 135 },
      dbp: { min: 50, max: 90, critMin: 35, critMax: 115 },
      spo2: { min: 95, max: 100, critMin: 90, critMax: 100 },
      etco2: { min: 35, max: 45, critMin: 25, critMax: 55 },
      temp: { min: 37.0, max: 39.0, critMin: 35.5, critMax: 40.2 }
    },
    felino: {
      hr: { min: 100, max: 180, critMin: 80, critMax: 220 },
      rr: { min: 10, max: 30, critMin: 6, critMax: 45 },
      sbp: { min: 90, max: 140, critMin: 75, critMax: 190 },
      mbp: { min: 65, max: 100, critMin: 55, critMax: 140 },
      dbp: { min: 50, max: 90, critMin: 35, critMax: 115 },
      spo2: { min: 95, max: 100, critMin: 90, critMax: 100 },
      etco2: { min: 32, max: 42, critMin: 22, critMax: 52 },
      temp: { min: 37.0, max: 39.0, critMin: 35.5, critMax: 40.2 }
    },
    equino: {
      hr: { min: 28, max: 48, critMin: 22, critMax: 70 },
      rr: { min: 6, max: 16, critMin: 4, critMax: 28 },
      sbp: { min: 90, max: 140, critMin: 75, critMax: 180 },
      mbp: { min: 70, max: 110, critMin: 60, critMax: 130 },
      dbp: { min: 55, max: 90, critMin: 40, critMax: 110 },
      spo2: { min: 95, max: 100, critMin: 90, critMax: 100 },
      etco2: { min: 35, max: 50, critMin: 25, critMax: 58 },
      temp: { min: 36.5, max: 38.5, critMin: 35.5, critMax: 39.5 }
    },
    silvestre: {
      hr: { min: 120, max: 260, critMin: 90, critMax: 300 },
      rr: { min: 15, max: 50, critMin: 8, critMax: 70 },
      sbp: { min: 90, max: 140, critMin: 75, critMax: 170 },
      mbp: { min: 60, max: 105, critMin: 50, critMax: 125 },
      dbp: { min: 45, max: 90, critMin: 35, critMax: 110 },
      spo2: { min: 95, max: 100, critMin: 90, critMax: 100 },
      etco2: { min: 32, max: 45, critMin: 24, critMax: 55 },
      temp: { min: 37.0, max: 39.5, critMin: 35.5, critMax: 40.5 }
    }
  };

  /* =========================================================================
   * 2. UTILITÁRIOS DE TEMPO, NORMALIZAÇÃO E DESENHO
   * ========================================================================= */

  var FONT_SANS = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function toNumber(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    if (typeof val === 'string') {
      var cleaned = val.trim().replace(',', '.');
      if (!cleaned) return null;
      var parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  function parseTimestampMs(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' && Number.isFinite(val)) {
      // Se parecer segundos epoch (ex: 10 dígitos), converter para ms
      return val > 0 && val < 1e11 ? val * 1000 : val;
    }
    if (val instanceof Date) {
      var t = val.getTime();
      return Number.isFinite(t) ? t : null;
    }
    if (typeof val === 'string') {
      var s = val.trim();
      if (!s) return null;
      // Suporta formato "HH:MM" ou "HH:MM:SS"
      var hhmm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
      if (hhmm) {
        var now = new Date();
        now.setHours(Number(hhmm[1]), Number(hhmm[2]), Number(hhmm[3] || 0), 0);
        return now.getTime();
      }
      var parsed = Date.parse(s);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatClockTime(tsOrDate) {
    var ms = parseTimestampMs(tsOrDate);
    if (ms === null) return '';
    var d = new Date(ms);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function getElapsedMs(startedAt, endAt) {
    var startMs = parseTimestampMs(startedAt);
    if (startMs === null) return 0;
    var endMs = endAt !== undefined && endAt !== null ? parseTimestampMs(endAt) : Date.now();
    if (endMs === null) endMs = Date.now();
    return Math.max(0, endMs - startMs);
  }

  function formatTimer(msOrSec, options) {
    var opts = options || {};
    var ms = Number(msOrSec);
    if (!Number.isFinite(ms) || ms < 0) ms = 0;
    if (opts.unit === 's') ms = ms * 1000;
    var totalSeconds = Math.floor(ms / 1000);
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    if (hours > 0 || opts.alwaysHours) {
      return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds);
    }
    return pad2(minutes) + ':' + pad2(seconds);
  }

  function formatElapsedFrom(startedAt, endAt, options) {
    var ms = getElapsedMs(startedAt, endAt);
    return {
      ms: ms,
      minutes: Math.floor(ms / 60000),
      formatted: formatTimer(ms, options),
      shortFormatted: formatTimer(ms, { alwaysHours: false })
    };
  }

  function createTimer(onTick) {
    var intervalId = null;
    var startAt = null;

    function tick() {
      if (typeof onTick === 'function') {
        onTick(formatElapsedFrom(startAt));
      }
    }

    return {
      start: function (startedAt) {
        startAt = startedAt || Date.now();
        if (intervalId) global.clearInterval(intervalId);
        tick();
        intervalId = global.setInterval(tick, 1000);
        return startAt;
      },
      stop: function () {
        if (intervalId) {
          global.clearInterval(intervalId);
          intervalId = null;
        }
      },
      setStartedAt: function (startedAt) {
        startAt = startedAt;
        tick();
      },
      getElapsed: function () {
        return formatElapsedFrom(startAt);
      }
    };
  }

  function normalizeText(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function normalizeSpeciesKey(species) {
    var s = normalizeText(species);
    if (!s) return 'canino';
    if (s.indexOf('fel') !== -1 || s.indexOf('gat') !== -1 || s === 'cat') return 'felino';
    if (s.indexOf('equ') !== -1 || s.indexOf('cav') !== -1 || s === 'horse') return 'equino';
    if (
      s.indexOf('silv') !== -1 ||
      s.indexOf('exot') !== -1 ||
      s.indexOf('lag') !== -1 ||
      s.indexOf('coel') !== -1 ||
      s.indexOf('rab') !== -1
    ) {
      return 'silvestre';
    }
    if (s.indexOf('can') !== -1 || s.indexOf('cao') !== -1 || s === 'dog') return 'canino';
    return s;
  }

  function extractSeriesValue(reading, key) {
    if (!reading || typeof reading !== 'object') return null;
    var aliases = {
      hr: ['hr', 'fc', 'heartRate'],
      sbp: ['sbp', 'pas', 'paSistolica', 'systolic'],
      mbp: ['mbp', 'pam', 'map', 'paMedia', 'meanBP'],
      dbp: ['dbp', 'pad', 'paDiastolica', 'diastolic'],
      spo2: ['spo2', 'spO2', 'sat', 'oxygenSat'],
      etco2: ['etco2', 'etCO2', 'capno', 'co2'],
      rr: ['rr', 'fr', 'respRate'],
      temp: ['temp', 'temperature', 'temperatura']
    };
    var keys = aliases[key] || [key];
    for (var i = 0; i < keys.length; i++) {
      if (reading[keys[i]] !== undefined && reading[keys[i]] !== null && reading[keys[i]] !== '') {
        var num = toNumber(reading[keys[i]]);
        if (num !== null) return num;
      }
    }
    return null;
  }

  function normalizeCaseData(caseData) {
    var data = caseData || {};
    var monitoringObj = !Array.isArray(data.monitoring) && data.monitoring && typeof data.monitoring === 'object'
      ? data.monitoring
      : null;

    var rawReadings = Array.isArray(data.monitoring)
      ? data.monitoring
      : monitoringObj && Array.isArray(monitoringObj.readings)
        ? monitoringObj.readings
        : Array.isArray(data.readings)
          ? data.readings
          : [];

    var rawEvents = Array.isArray(data.events)
      ? data.events
      : monitoringObj && Array.isArray(monitoringObj.events)
        ? monitoringObj.events
        : [];

    var startedAtMs = parseTimestampMs(
      (monitoringObj && monitoringObj.startedAt) || data.startedAt || data.monitoringStart
    );

    // Determinar referência temporal inicial caso startedAt não exista
    if (startedAtMs === null && rawReadings.length > 0) {
      for (var r = 0; r < rawReadings.length; r++) {
        var cand = rawReadings[r];
        if (!cand) continue;
        var candidateTs = parseTimestampMs(cand.timestamp || cand.time || cand.hora || cand.at || cand.recordedAt);
        if (candidateTs !== null) {
          var candMin = toNumber(
            cand.elapsedMin !== undefined
              ? cand.elapsedMin
              : cand.elapsed !== undefined
                ? cand.elapsed
                : cand.minute !== undefined
                  ? cand.minute
                  : cand.min
          );
          startedAtMs = candMin !== null ? candidateTs - candMin * 60000 : candidateTs;
          break;
        }
      }
    }

    var readings = [];
    for (var i = 0; i < rawReadings.length; i++) {
      var raw = rawReadings[i];
      if (!raw || typeof raw !== 'object') continue;

      var tsMs = parseTimestampMs(raw.timestamp || raw.time || raw.hora || raw.at || raw.recordedAt);
      if (tsMs !== null && startedAtMs !== null && tsMs - startedAtMs < -12 * 3600000) {
        tsMs += 24 * 3600000;
      }

      var minute = toNumber(
        raw.elapsedMin !== undefined
          ? raw.elapsedMin
          : raw.elapsed !== undefined
            ? raw.elapsed
            : raw.minute !== undefined
              ? raw.minute
              : raw.min !== undefined
                ? raw.min
                : raw.t
      );

      if (minute === null && tsMs !== null && startedAtMs !== null) {
        minute = Math.round(((tsMs - startedAtMs) / 60000) * 10) / 10;
      }
      if (minute === null) {
        minute = i * 5;
      }
      if (tsMs === null && startedAtMs !== null) {
        tsMs = startedAtMs + minute * 60000;
      }

      var item = {
        raw: raw,
        minute: minute,
        timestampMs: tsMs,
        clockLabel: tsMs !== null ? formatClockTime(tsMs) : '',
        note: raw.notes || raw.note || raw.obs || '',
        values: {}
      };

      for (var s = 0; s < SERIES_ORDER.length; s++) {
        var sk = SERIES_ORDER[s];
        item.values[sk] = extractSeriesValue(raw, sk);
      }

      readings.push(item);
    }

    readings.sort(function (a, b) {
      return a.minute - b.minute;
    });

    var events = [];
    for (var e = 0; e < rawEvents.length; e++) {
      var ev = rawEvents[e];
      if (!ev || typeof ev !== 'object') continue;
      var evTsMs = parseTimestampMs(ev.timestamp || ev.time || ev.hora || ev.at || ev.recordedAt);
      if (evTsMs !== null && startedAtMs !== null && evTsMs - startedAtMs < -12 * 3600000) {
        evTsMs += 24 * 3600000;
      }
      var evMin = toNumber(
        ev.elapsedMin !== undefined
          ? ev.elapsedMin
          : ev.elapsed !== undefined
            ? ev.elapsed
            : ev.minute !== undefined
              ? ev.minute
              : ev.min
      );
      if (evMin === null && evTsMs !== null && startedAtMs !== null) {
        evMin = Math.round(((evTsMs - startedAtMs) / 60000) * 10) / 10;
      }
      if (evMin === null) evMin = 0;
      if (evTsMs === null && startedAtMs !== null) {
        evTsMs = startedAtMs + evMin * 60000;
      }

      var evType = ev.type || ev.tipo || ev.category || ev.label || ev.name || 'Evento';
      var evStyle = resolveEventStyle(evType, ev.label || ev.name);
      var evLabel = ev.label || ev.name || evStyle.short || evType;
      events.push({
        raw: ev,
        type: evType,
        label: evLabel,
        note: ev.description || ev.descricao || ev.note || ev.detail || '',
        minute: evMin,
        timestampMs: evTsMs,
        clockLabel: evTsMs !== null ? formatClockTime(evTsMs) : '',
        style: evStyle
      });
    }

    events.sort(function (a, b) {
      return a.minute - b.minute;
    });

    var patient = data.patient && typeof data.patient === 'object' ? data.patient : {};
    var procedure = data.procedure && typeof data.procedure === 'object'
      ? data.procedure
      : { name: patient.procedure || (typeof data.procedure === 'string' ? data.procedure : '') };
    var species = patient.species || data.species || 'canino';

    return {
      patient: patient,
      procedure: procedure,
      species: species,
      startedAtMs: startedAtMs,
      readings: readings,
      events: events
    };
  }

  function resolveEventStyle(type, label) {
    var norm = normalizeText(type || label);
    if (norm.indexOf('mpa') !== -1 || norm.indexOf('pre') !== -1) return EVENT_STYLES.mpa;
    if (norm.indexOf('induc') !== -1) return EVENT_STYLES.inducao;
    if (norm.indexOf('intub') !== -1) return EVENT_STYLES.intubacao;
    if (norm.indexOf('bloq') !== -1 || norm.indexOf('epidur') !== -1 || norm.indexOf('local') !== -1) {
      return EVENT_STYLES.bloqueio;
    }
    if (norm.indexOf('incis') !== -1) return EVENT_STYLES.incisao;
    if (norm.indexOf('bolus') !== -1 || norm.indexOf('resgat') !== -1) return EVENT_STYLES.bolus;
    if (norm.indexOf('intercor') !== -1 || norm.indexOf('emerg') !== -1 || norm.indexOf('alerta') !== -1) {
      return EVENT_STYLES.intercorrencia;
    }
    if (norm.indexOf('fim') !== -1 || norm.indexOf('termino') !== -1) return EVENT_STYLES.fim_cirurgia;
    if (norm.indexOf('extub') !== -1 || norm.indexOf('recuper') !== -1) return EVENT_STYLES.extubacao;
    return EVENT_STYLES.default;
  }

  /* =========================================================================
   * 3. AVALIAÇÃO DE ALERTAS FISIOLÓGICOS POR ESPÉCIE
   * ========================================================================= */

  function parseRangeEntry(entry) {
    if (!entry) return null;
    if (Array.isArray(entry) && entry.length >= 2) {
      return {
        min: toNumber(entry[0]),
        max: toNumber(entry[1]),
        critMin: null,
        critMax: null
      };
    }
    if (typeof entry === 'object') {
      var minVal = toNumber(entry.min !== undefined ? entry.min : entry.low);
      var maxVal = toNumber(entry.max !== undefined ? entry.max : entry.high);
      if (minVal === null && maxVal === null) return null;
      return {
        min: minVal,
        max: maxVal,
        critMin: toNumber(entry.critMin !== undefined ? entry.critMin : entry.criticalLow),
        critMax: toNumber(entry.critMax !== undefined ? entry.critMax : entry.criticalHigh)
      };
    }
    return null;
  }

  function getSpeciesRange(species, param) {
    var spKey = normalizeSpeciesKey(species);
    var dbRanges = AV.DB && AV.DB.SPECIES_RANGES ? AV.DB.SPECIES_RANGES : null;

    var speciesObj = null;
    if (dbRanges) {
      speciesObj = dbRanges[species] || dbRanges[spKey] || null;
      if (!speciesObj) {
        var keys = Object.keys(dbRanges);
        for (var i = 0; i < keys.length; i++) {
          if (normalizeSpeciesKey(keys[i]) === spKey) {
            speciesObj = dbRanges[keys[i]];
            break;
          }
        }
      }
    }

    var fallbackSpecies = DEFAULT_SPECIES_RANGES[spKey] || DEFAULT_SPECIES_RANGES.canino;
    var fallback = fallbackSpecies[param] || DEFAULT_SPECIES_RANGES.canino[param] || null;

    if (speciesObj && typeof speciesObj === 'object') {
      var aliases = {
        hr: ['hr', 'fc'],
        rr: ['rr', 'fr'],
        sbp: ['sbp', 'pas'],
        mbp: ['mbp', 'pam', 'map'],
        dbp: ['dbp', 'pad'],
        spo2: ['spo2'],
        etco2: ['etco2'],
        temp: ['temp', 'temperature']
      };
      var candidates = aliases[param] || [param];
      var found = null;
      for (var c = 0; c < candidates.length; c++) {
        if (speciesObj[candidates[c]]) {
          found = parseRangeEntry(speciesObj[candidates[c]]);
          if (found) break;
        }
      }
      if (found) {
        return {
          min: found.min !== null ? found.min : (fallback ? fallback.min : null),
          max: found.max !== null ? found.max : (fallback ? fallback.max : null),
          critMin: found.critMin !== null ? found.critMin : (fallback ? fallback.critMin : null),
          critMax: found.critMax !== null ? found.critMax : (fallback ? fallback.critMax : null)
        };
      }
    }

    return fallback;
  }

  function formatAlertValue(param, val) {
    if (param === 'temp') return val.toFixed(1);
    return String(Math.round(val));
  }

  function buildAlertMessage(param, direction, val) {
    var v = formatAlertValue(param, val);
    switch (param) {
      case 'hr':
        return direction === 'low' ? 'Bradicardia (FC ' + v + ' bpm)' : 'Taquicardia (FC ' + v + ' bpm)';
      case 'sbp':
        return direction === 'low'
          ? 'Hipotensão Sistólica (PAS ' + v + ' mmHg)'
          : 'Hipertensão Sistólica (PAS ' + v + ' mmHg)';
      case 'mbp':
        return direction === 'low' ? 'Hipotensão (PAM ' + v + ' mmHg)' : 'Hipertensão (PAM ' + v + ' mmHg)';
      case 'dbp':
        return direction === 'low'
          ? 'Hipotensão Diastólica (PAD ' + v + ' mmHg)'
          : 'Hipertensão Diastólica (PAD ' + v + ' mmHg)';
      case 'spo2':
        return 'Dessaturação (SpO₂ ' + v + '%)';
      case 'etco2':
        return direction === 'low' ? 'Hipocapnia (EtCO₂ ' + v + ' mmHg)' : 'Hipercapnia (EtCO₂ ' + v + ' mmHg)';
      case 'rr':
        if (val === 0) return 'Apneia (FR 0 mpm)';
        return direction === 'low' ? 'Bradipneia (FR ' + v + ' mpm)' : 'Taquipneia (FR ' + v + ' mpm)';
      case 'temp':
        return direction === 'low' ? 'Hipotermia (' + v + ' °C)' : 'Hipertermia (' + v + ' °C)';
      default:
        return param.toUpperCase() + ' alterado (' + v + ')';
    }
  }

  function queryExternalVitalStatus(species, param, val) {
    if (!AV.Calc || typeof AV.Calc.checkVitalStatus !== 'function') return null;
    try {
      var res = AV.Calc.checkVitalStatus(species, param, val);
      if (res && typeof res === 'object' && res.status) return res;
      if (typeof res === 'string') return { status: res };
    } catch (_err) {
      // Ignora erro caso a assinatura de Calc.checkVitalStatus seja diferente
    }
    return null;
  }

  function evaluateAlerts(species, reading) {
    if (!reading || typeof reading !== 'object') return [];
    var alerts = [];
    var evalOrder = ['spo2', 'mbp', 'hr', 'etco2', 'rr', 'temp', 'sbp', 'dbp'];

    for (var i = 0; i < evalOrder.length; i++) {
      var param = evalOrder[i];
      var val = extractSeriesValue(reading, param);
      if (val === null) continue;

      var range = getSpeciesRange(species, param);
      var ext = queryExternalVitalStatus(species, param, val);

      var direction = null;
      var severity = null;

      if (range) {
        if (range.min !== null && val < range.min) {
          direction = 'low';
          severity = range.critMin !== null && val <= range.critMin ? 'critical' : 'warning';
        } else if (range.max !== null && val > range.max) {
          direction = 'high';
          severity = range.critMax !== null && val >= range.critMax ? 'critical' : 'warning';
        }
      }

      // Se Calc.checkVitalStatus sinalizou crítico/alerta, respeitar severidade
      if (ext && ext.status) {
        var st = normalizeText(ext.status);
        if (st === 'critical' || st === 'danger' || st === 'critico') {
          severity = 'critical';
          if (!direction) {
            direction = range && range.max !== null && val > range.max ? 'high' : 'low';
          }
        } else if ((st === 'warning' || st === 'alert' || st === 'low' || st === 'high') && !severity) {
          severity = 'warning';
          direction = st === 'high' ? 'high' : 'low';
        }
      }

      if (param === 'rr' && val === 0) {
        direction = 'low';
        severity = 'critical';
      }

      if (!direction || !severity) continue;

      var cfg = SERIES_CONFIG[param];
      var message = buildAlertMessage(param, direction, val);
      alerts.push({
        param: param,
        label: cfg.label,
        unit: cfg.unit,
        value: val,
        direction: direction,
        severity: severity,
        range: range,
        labelText: message,
        message: message,
        toString: function () {
          return this.message;
        }
      });
    }

    alerts.sort(function (a, b) {
      if (a.severity === b.severity) return 0;
      return a.severity === 'critical' ? -1 : 1;
    });

    return alerts;
  }

  /* =========================================================================
   * 4. PRIMITIVAS GRÁFICAS CANVAS (SEM DEPENDÊNCIAS)
   * ========================================================================= */

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r || 0, w / 2, h / 2);
    if (radius < 0) radius = 0;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function getSeriesColor(cfg, themeName) {
    return themeName === 'light' ? cfg.colorLight : cfg.colorDark;
  }

  function drawMarker(ctx, shape, x, y, radius, fillColor, strokeColor, lineWidth) {
    ctx.save();
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor || '#0B1220';
    ctx.lineWidth = lineWidth || 1.4;

    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'ring') {
      ctx.beginPath();
      ctx.arc(x, y, radius + 0.5, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor || '#0B1220';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    } else if (shape === 'square') {
      var s = radius * 1.7;
      ctx.beginPath();
      ctx.rect(x - s / 2, y - s / 2, s, s);
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'diamond') {
      var d = radius * 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'triangleUp') {
      var tu = radius * 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y - tu);
      ctx.lineTo(x + tu * 0.95, y + tu * 0.85);
      ctx.lineTo(x - tu * 0.95, y + tu * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'triangleDown') {
      var td = radius * 1.3;
      ctx.beginPath();
      ctx.moveTo(x - td * 0.95, y - td * 0.85);
      ctx.lineTo(x + td * 0.95, y - td * 0.85);
      ctx.lineTo(x, y + td);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'pentagon') {
      var p = radius * 1.25;
      ctx.beginPath();
      for (var k = 0; k < 5; k++) {
        var ang = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
        var px = x + Math.cos(ang) * p;
        var py = y + Math.sin(ang) * p;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'cross') {
      var c = radius * 1.15;
      ctx.beginPath();
      ctx.arc(x, y, radius + 0.8, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor || '#0B1220';
      ctx.fill();
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - c, y);
      ctx.lineTo(x + c, y);
      ctx.moveTo(x, y - c);
      ctx.lineTo(x, y + c);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Traça curva suave usando interpolação cúbica monótona de Fritsch-Carlson.
   * Evita overshoot artificial acima/abaixo dos valores clínicos reais.
   */
  function drawMonotoneCurve(ctx, points, plotTop, plotBottom, smooth) {
    var n = points.length;
    if (n < 2) return;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    if (!smooth || n === 2) {
      for (var i = 1; i < n; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      return;
    }

    var dx = new Array(n - 1);
    var dy = new Array(n - 1);
    var slopes = new Array(n - 1);
    for (var j = 0; j < n - 1; j++) {
      dx[j] = points[j + 1].x - points[j].x;
      dy[j] = points[j + 1].y - points[j].y;
      slopes[j] = dx[j] > 1e-6 ? dy[j] / dx[j] : 0;
    }

    var tangents = new Array(n);
    tangents[0] = slopes[0];
    tangents[n - 1] = slopes[n - 2];

    for (var k = 1; k < n - 1; k++) {
      if (slopes[k - 1] * slopes[k] <= 0) {
        tangents[k] = 0;
      } else {
        var w1 = 2 * dx[k] + dx[k - 1];
        var w2 = dx[k] + 2 * dx[k - 1];
        tangents[k] = (w1 + w2) / (w1 / slopes[k - 1] + w2 / slopes[k]);
      }
    }

    for (var m = 0; m < n - 1; m++) {
      var segDx = dx[m];
      if (segDx <= 1e-6) {
        ctx.lineTo(points[m + 1].x, points[m + 1].y);
        continue;
      }
      var cp1x = points[m].x + segDx / 3;
      var cp1y = clamp(points[m].y + (tangents[m] * segDx) / 3, plotTop, plotBottom);
      var cp2x = points[m + 1].x - segDx / 3;
      var cp2y = clamp(points[m + 1].y - (tangents[m + 1] * segDx) / 3, plotTop, plotBottom);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, points[m + 1].x, points[m + 1].y);
    }

    ctx.stroke();
  }

  /* =========================================================================
   * 5. MOTOR DE RENDERIZAÇÃO DO GRÁFICO (INTERATIVO + OFFSCREEN EXPORT)
   * ========================================================================= */

  function computeDomains(normalized, visibleSeries, yScaleMode) {
    var readings = normalized.readings;
    var events = normalized.events;

    var minT = Infinity;
    var maxT = -Infinity;
    var maxLeftVal = 0;
    var minTempVal = Infinity;
    var maxTempVal = -Infinity;

    for (var i = 0; i < readings.length; i++) {
      var r = readings[i];
      if (r.minute < minT) minT = r.minute;
      if (r.minute > maxT) maxT = r.minute;

      for (var s = 0; s < SERIES_ORDER.length; s++) {
        var sk = SERIES_ORDER[s];
        if (visibleSeries && visibleSeries[sk] === false) continue;
        var val = r.values[sk];
        if (val === null || val === undefined) continue;
        if (SERIES_CONFIG[sk].axis === 'right') {
          if (val < minTempVal) minTempVal = val;
          if (val > maxTempVal) maxTempVal = val;
        } else {
          if (val > maxLeftVal) maxLeftVal = val;
        }
      }
    }

    for (var e = 0; e < events.length; e++) {
      if (events[e].minute < minT) minT = events[e].minute;
      if (events[e].minute > maxT) maxT = events[e].minute;
    }

    if (!Number.isFinite(minT) || !Number.isFinite(maxT)) {
      minT = 0;
      maxT = 30;
    } else if (Math.abs(maxT - minT) < 1e-6) {
      // Proteção absoluta contra divisão por zero quando há apenas 1 ponto ou mesmo minuto
      if (minT <= 2) {
        minT = 0;
        maxT = Math.max(10, maxT + 10);
      } else {
        minT = Math.max(0, minT - 5);
        maxT = maxT + 5;
      }
    } else {
      // Pequena folga nas bordas para marcadores não serem cortados
      var span = maxT - minT;
      var pad = Math.max(1, span * 0.04);
      minT = minT >= 0 ? Math.max(0, minT - pad * 0.4) : minT - pad * 0.4;
      maxT = maxT + pad;
    }

    var leftMin = 0;
    var leftMax = 220;
    if (yScaleMode === 'fixed220') {
      leftMax = maxLeftVal > 220 ? Math.ceil(maxLeftVal / 20) * 20 : 220;
    } else {
      // Modo Auto: ajusta teto aos valores visíveis para maximizar resolução (ex: 0-140 ou 0-160)
      if (maxLeftVal > 0) {
        leftMax = Math.max(120, Math.ceil((maxLeftVal + 14) / 20) * 20);
      } else {
        leftMax = 160;
      }
    }

    var tempMin = 32;
    var tempMax = 42;
    if (Number.isFinite(minTempVal) && minTempVal < 32) {
      tempMin = Math.floor(minTempVal / 2) * 2;
    }
    if (Number.isFinite(maxTempVal) && maxTempVal > 42) {
      tempMax = Math.ceil(maxTempVal / 2) * 2;
    }

    return {
      minT: minT,
      maxT: maxT,
      xSpan: Math.max(1, maxT - minT),
      leftMin: leftMin,
      leftMax: leftMax,
      leftSpan: Math.max(1, leftMax - leftMin),
      tempMin: tempMin,
      tempMax: tempMax,
      tempSpan: Math.max(1, tempMax - tempMin)
    };
  }

  function pickNiceTimeStep(xSpan, plotWidth) {
    var maxLabels = Math.max(2, Math.floor(plotWidth / 58));
    var candidates = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120];
    for (var i = 0; i < candidates.length; i++) {
      if (xSpan / candidates[i] <= maxLabels) return candidates[i];
    }
    return Math.ceil(xSpan / maxLabels / 30) * 30;
  }

  function pickLeftYStep(leftMax, plotHeight) {
    if (leftMax <= 140 && plotHeight >= 210) return 10;
    if (leftMax <= 260 && plotHeight >= 180) return 20;
    if (leftMax > 260 && plotHeight >= 200) return 40;
    return leftMax > 260 ? 50 : 20;
  }

  function formatMinuteTick(minVal) {
    var rounded = Math.round(minVal * 10) / 10;
    return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1)) + "'";
  }

  function renderChartToContext(ctx, width, height, normalized, renderOpts) {
    var opts = renderOpts || {};
    var themeName = opts.theme === 'light' ? 'light' : 'dark';
    var theme = THEMES[themeName];
    var visibleSeries = opts.visibleSeries || {};
    var smooth = opts.smooth !== false;
    var showLegend = opts.showLegend !== false;
    var showHeader = Boolean(opts.showHeader);
    var highlightBand = opts.highlightBand !== false;
    var activeIndex = typeof opts.activeIndex === 'number' ? opts.activeIndex : -1;
    var yScaleMode = opts.yScaleMode || 'auto';
    var showValues = opts.showValues || 'latest';
    var isCompact = width < 480;

    // 1. Fundo
    ctx.save();
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    var padLeft = isCompact ? 38 : 48;
    var padRight = isCompact ? 38 : 48;
    var topCursor = opts.isExport ? 16 : 10;

    // 2. Cabeçalho opcional (usado em exportação para PDF/DOCX)
    if (showHeader) {
      var p = normalized.patient || {};
      var proc = normalized.procedure || {};
      var titleParts = [];
      if (p.name) titleParts.push(p.name);
      if (p.species) titleParts.push('(' + p.species + (p.weightKg ? ', ' + p.weightKg + ' kg' : '') + ')');
      if (proc.name || proc.procedureName) titleParts.push('— ' + (proc.name || proc.procedureName));
      var mainTitle = titleParts.length > 0 ? titleParts.join(' ') : 'Monitoramento Anestésico Transoperatório';

      ctx.fillStyle = theme.textPrimary;
      ctx.font = '700 ' + (isCompact ? 13 : 16) + 'px ' + FONT_SANS;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(mainTitle, 20, topCursor);

      var durationTxt = '';
      if (normalized.readings.length > 0) {
        var lastMin = normalized.readings[normalized.readings.length - 1].minute;
        var firstClock = normalized.readings[0].clockLabel;
        var lastClock = normalized.readings[normalized.readings.length - 1].clockLabel;
        durationTxt = 'Duração: ' + Math.round(lastMin) + ' min';
        if (firstClock && lastClock) durationTxt += ' (' + firstClock + ' – ' + lastClock + ')';
      } else {
        durationTxt = 'Registro Multiparamétrico';
      }

      ctx.fillStyle = theme.textSecondary;
      ctx.font = '500 ' + (isCompact ? 11 : 12) + 'px ' + FONT_SANS;
      ctx.textAlign = 'right';
      ctx.fillText(durationTxt, width - 20, topCursor + 2);

      topCursor += isCompact ? 22 : 26;
    }

    // 3. Legenda no topo
    var legendHeight = 0;
    if (showLegend) {
      var legResult = drawLegendBar(ctx, width, topCursor, visibleSeries, themeName, theme, isCompact);
      legendHeight = legResult.height;
      topCursor += legendHeight + 4;
    }

    // Reservar espaço para tags de eventos no topo da área de plotagem
    var hasEvents = normalized.events.length > 0;
    var eventHeaderSpace = hasEvents ? (isCompact ? 42 : 46) : 14;
    var padBottom = normalized.startedAtMs !== null || normalized.readings.some(function (r) { return Boolean(r.clockLabel); })
      ? (isCompact ? 38 : 42)
      : (isCompact ? 26 : 30);

    var plotX = padLeft;
    var plotY = topCursor + eventHeaderSpace;
    var plotW = Math.max(60, width - padLeft - padRight);
    var plotH = Math.max(80, height - plotY - padBottom);

    // 4. Fundo da área de plotagem
    drawRoundedRect(ctx, plotX, plotY, plotW, plotH, 6);
    ctx.fillStyle = theme.plotBg;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Estado vazio se não houver leituras nem eventos
    if (normalized.readings.length === 0 && normalized.events.length === 0) {
      drawEmptyState(ctx, plotX, plotY, plotW, plotH, theme, isCompact);
      ctx.restore();
      return { hitPoints: [], plotRect: { x: plotX, y: plotY, w: plotW, h: plotH } };
    }

    var domains = computeDomains(normalized, visibleSeries, yScaleMode);

    function mapX(minute) {
      return plotX + ((minute - domains.minT) / domains.xSpan) * plotW;
    }
    function mapLeftY(val) {
      return plotY + plotH - ((val - domains.leftMin) / domains.leftSpan) * plotH;
    }
    function mapRightY(val) {
      return plotY + plotH - ((val - domains.tempMin) / domains.tempSpan) * plotH;
    }

    // 5. Faixa sutil de destaque (PAM ideal 60–100 mmHg)
    if (highlightBand) {
      var yBandTop = mapLeftY(100);
      var yBandBottom = mapLeftY(60);
      ctx.fillStyle = theme.highlightBand;
      ctx.fillRect(plotX + 1, yBandTop, plotW - 2, Math.max(0, yBandBottom - yBandTop));
      ctx.strokeStyle = theme.highlightBorder;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plotX, yBandTop);
      ctx.lineTo(plotX + plotW, yBandTop);
      ctx.moveTo(plotX, yBandBottom);
      ctx.lineTo(plotX + plotW, yBandBottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 6. Grade horizontal & Eixo Y Esquerdo (escala granular 10 em 10 / 20 em 20)
    var yStep = pickLeftYStep(domains.leftMax, plotH);
    var minorStep = yStep === 20 ? 10 : (yStep === 40 ? 20 : 0);
    ctx.font = '600 ' + (isCompact ? 10.5 : 11.5) + 'px ' + FONT_SANS;
    ctx.textBaseline = 'middle';

    if (minorStep > 0) {
      ctx.save();
      ctx.strokeStyle = themeName === 'dark' ? 'rgba(148, 163, 184, 0.08)' : 'rgba(100, 116, 139, 0.10)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      for (var ym = domains.leftMin + minorStep; ym < domains.leftMax; ym += minorStep) {
        if (ym % yStep === 0) continue;
        var yym = Math.round(mapLeftY(ym)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(plotX, yym);
        ctx.lineTo(plotX + plotW, yym);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (var yVal = domains.leftMin; yVal <= domains.leftMax; yVal += yStep) {
      var yy = Math.round(mapLeftY(yVal)) + 0.5;
      var isMajor50 = yVal % 50 === 0 || yVal % 100 === 0;
      ctx.strokeStyle = isMajor50 ? theme.gridMajor : theme.grid;
      ctx.lineWidth = isMajor50 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(plotX, yy);
      ctx.lineTo(plotX + plotW, yy);
      ctx.stroke();

      ctx.fillStyle = theme.textSecondary;
      ctx.textAlign = 'right';
      ctx.fillText(String(yVal), plotX - 6, yy);
    }

    // Rótulo unidade eixo esquerdo (compacto à esquerda de plotX para não colidir com eventos)
    ctx.fillStyle = theme.textMuted;
    ctx.font = '600 9px ' + FONT_SANS;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('mmHg', plotX - 5, plotY - 4);

    // 7. Eixo Y Direito (Temperatura 32–42 °C)
    var showRightAxis = visibleSeries.temp !== false;
    if (showRightAxis) {
      var tempColor = getSeriesColor(SERIES_CONFIG.temp, themeName);
      ctx.font = '600 ' + (isCompact ? 10 : 11) + 'px ' + FONT_SANS;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = tempColor;

      var tempStep = plotH >= 200 ? 1 : 2;
      for (var tVal = domains.tempMin; tVal <= domains.tempMax; tVal += tempStep) {
        var ty = mapRightY(tVal);
        ctx.fillText(tVal.toFixed(0) + '°', plotX + plotW + 6, ty);
        // Pequeno tick no eixo direito
        ctx.strokeStyle = tempColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plotX + plotW, ty);
        ctx.lineTo(plotX + plotW + 3, ty);
        ctx.stroke();
      }

      ctx.font = '700 9.5px ' + FONT_SANS;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Temp °C', plotX + plotW + 4, plotY - 4);
    }

    // 8. Grade vertical & Eixo X (Minutos + HH:MM)
    var xStep = pickNiceTimeStep(domains.xSpan, plotW);
    var firstTick = Math.ceil(domains.minT / xStep) * xStep;
    if (domains.minT <= 0.01) firstTick = 0;

    var tickValues = [];
    if (normalized.readings.length === 1) {
      tickValues.push(normalized.readings[0].minute);
      var extraTick = firstTick;
      while (extraTick <= domains.maxT) {
        if (Math.abs(extraTick - normalized.readings[0].minute) >= xStep * 0.6) {
          tickValues.push(extraTick);
        }
        extraTick += xStep;
      }
      tickValues.sort(function (a, b) { return a - b; });
    } else {
      for (var xt = firstTick; xt <= domains.maxT + 0.001; xt += xStep) {
        tickValues.push(xt);
      }
    }

    var lastLabelX = -Infinity;
    var minLabelDist = isCompact ? 44 : 54;

    for (var ti = 0; ti < tickValues.length; ti++) {
      var tv = tickValues[ti];
      var tx = mapX(tv);
      if (tx < plotX - 1 || tx > plotX + plotW + 1) continue;

      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(tx) + 0.5, plotY);
      ctx.lineTo(Math.round(tx) + 0.5, plotY + plotH);
      ctx.stroke();

      if (tx - lastLabelX >= minLabelDist) {
        lastLabelX = tx;
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '600 ' + (isCompact ? 10 : 11) + 'px ' + FONT_SANS;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(formatMinuteTick(tv), tx, plotY + plotH + 5);

        if (normalized.startedAtMs !== null) {
          var clockStr = formatClockTime(normalized.startedAtMs + tv * 60000);
          if (clockStr) {
            ctx.fillStyle = theme.textMuted;
            ctx.font = '500 ' + (isCompact ? 9 : 10) + 'px ' + FONT_SANS;
            ctx.fillText(clockStr, tx, plotY + plotH + (isCompact ? 18 : 20));
          }
        }
      }
    }

    // 9. Marcadores Verticais de Eventos Cirúrgicos (com escalonamento anti-sobreposição)
    if (normalized.events.length > 0) {
      drawEventMarkers(ctx, normalized.events, mapX, plotX, plotY, plotW, plotH, themeName, theme, isCompact);
    }

    // 10. Linhas e Pontos das Séries (com clip na área de plotagem)
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX, plotY, plotW, plotH);
    ctx.clip();

    // Ordem de desenho: PA -> FR -> Temp -> EtCO2 -> SpO2 -> FC (FC por cima para leitura fácil)
    var drawOrder = ['dbp', 'sbp', 'mbp', 'rr', 'temp', 'etco2', 'spo2', 'hr'];
    var markerRadius = isCompact ? 3.5 : 4.1;

    for (var d = 0; d < drawOrder.length; d++) {
      var sKey = drawOrder[d];
      if (visibleSeries[sKey] === false) continue;

      var cfg = SERIES_CONFIG[sKey];
      var color = getSeriesColor(cfg, themeName);
      var pts = [];

      for (var ri = 0; ri < normalized.readings.length; ri++) {
        var rItem = normalized.readings[ri];
        var v = rItem.values[sKey];
        if (v === null || v === undefined) continue;
        var px = mapX(rItem.minute);
        var py = cfg.axis === 'right' ? mapRightY(v) : mapLeftY(v);
        pts.push({ x: px, y: py, val: v, readingIndex: ri });
      }

      if (pts.length === 0) continue;

      // Curva suave
      if (pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = cfg.lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (cfg.dash && cfg.dash.length) ctx.setLineDash(cfg.dash);
        drawMonotoneCurve(ctx, pts, plotY + 2, plotY + plotH - 2, smooth);
        ctx.restore();
      }

      // Marcadores em cada ponto + rótulos numéricos opcionais ('latest' ou 'all')
      for (var pi = 0; pi < pts.length; pi++) {
        var pt = pts[pi];
        var isSel = pt.readingIndex === activeIndex;
        var isLast = pi === pts.length - 1;
        drawMarker(
          ctx,
          cfg.marker,
          pt.x,
          pt.y,
          isSel ? markerRadius + 1.8 : markerRadius,
          color,
          theme.markerStroke,
          isSel ? 2.0 : 1.4
        );

        if (showValues === 'all' || (showValues === 'latest' && isLast)) {
          var valLabel = cfg.decimals > 0 ? Number(pt.val).toFixed(cfg.decimals) : String(Math.round(pt.val));
          ctx.save();
          ctx.font = '700 ' + (isCompact ? 9.5 : 10.5) + 'px ' + FONT_SANS;
          ctx.textBaseline = 'middle';
          var alignRightSide = pt.x + 28 < plotX + plotW;
          ctx.textAlign = alignRightSide ? 'left' : 'right';
          var lx = alignRightSide ? pt.x + 6 : pt.x - 6;
          var ly = clamp(pt.y - 7, plotY + 8, plotY + plotH - 8);
          ctx.lineWidth = 3;
          ctx.strokeStyle = theme.plotBg;
          ctx.strokeText(valLabel, lx, ly);
          ctx.fillStyle = color;
          ctx.fillText(valLabel, lx, ly);
          ctx.restore();
        }
      }
    }

    // 11. Crosshair e halo do ponto selecionado (interatividade)
    var hitPoints = [];
    for (var hi = 0; hi < normalized.readings.length; hi++) {
      hitPoints.push({
        index: hi,
        x: mapX(normalized.readings[hi].minute),
        reading: normalized.readings[hi]
      });
    }

    if (activeIndex >= 0 && activeIndex < hitPoints.length) {
      var activeHit = hitPoints[activeIndex];
      ctx.save();
      ctx.strokeStyle = theme.crosshair;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(activeHit.x, plotY);
      ctx.lineTo(activeHit.x, plotY + plotH);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // remove clip

    // 12. Tooltip interativo sobre o canvas
    if (activeIndex >= 0 && activeIndex < hitPoints.length && !opts.isExport) {
      drawTooltip(
        ctx,
        hitPoints[activeIndex],
        normalized,
        visibleSeries,
        plotX,
        plotY,
        plotW,
        plotH,
        themeName,
        theme,
        isCompact
      );
    }

    ctx.restore();
    return {
      hitPoints: hitPoints,
      plotRect: { x: plotX, y: plotY, w: plotW, h: plotH }
    };
  }

  function drawLegendBar(ctx, width, topY, visibleSeries, themeName, theme, isCompact) {
    var items = [];
    for (var i = 0; i < SERIES_ORDER.length; i++) {
      var k = SERIES_ORDER[i];
      items.push(SERIES_CONFIG[k]);
    }

    var fontSize = isCompact ? 10 : 11;
    ctx.font = '600 ' + fontSize + 'px ' + FONT_SANS;

    var startX = isCompact ? 12 : 20;
    var maxRight = width - (isCompact ? 12 : 20);
    var curX = startX;
    var curY = topY;
    var rowHeight = isCompact ? 18 : 20;
    var rows = 1;

    for (var j = 0; j < items.length; j++) {
      var cfg = items[j];
      var active = visibleSeries[cfg.key] !== false;
      var text = cfg.label + (isCompact ? '' : ' (' + cfg.unit + ')');
      var textW = ctx.measureText(text).width;
      var itemW = 24 + textW + (isCompact ? 10 : 14);

      if (curX + itemW > maxRight && curX > startX) {
        curX = startX;
        curY += rowHeight;
        rows++;
      }

      var color = getSeriesColor(cfg, themeName);
      ctx.save();
      ctx.globalAlpha = active ? 1 : 0.35;

      // Mini linha + marcador
      var lineY = curY + rowHeight / 2;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (cfg.dash && cfg.dash.length) ctx.setLineDash(cfg.dash);
      ctx.beginPath();
      ctx.moveTo(curX, lineY);
      ctx.lineTo(curX + 18, lineY);
      ctx.stroke();
      ctx.setLineDash([]);

      drawMarker(ctx, cfg.marker, curX + 9, lineY, 3.2, color, theme.bg, 1.2);

      ctx.fillStyle = active ? theme.textPrimary : theme.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, curX + 22, lineY);

      ctx.restore();
      curX += itemW;
    }

    return { height: rows * rowHeight };
  }

  function drawEventMarkers(ctx, events, mapX, plotX, plotY, plotW, plotH, themeName, theme, isCompact) {
    var rowLastEndX = [-Infinity, -Infinity, -Infinity];
    var tagHeight = isCompact ? 14 : 16;
    var rowGap = 2;
    ctx.font = '700 ' + (isCompact ? 9 : 10) + 'px ' + FONT_SANS;

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var ex = mapX(ev.minute);
      if (ex < plotX || ex > plotX + plotW) continue;

      var evColor = themeName === 'light' ? ev.style.colorLight : ev.style.colorDark;
      var tagText = ev.label || ev.style.short;
      if (tagText.length > 14) tagText = tagText.slice(0, 13) + '…';

      var textW = ctx.measureText(tagText).width;
      var pillW = textW + 10;

      // Escolher linha (tier) sem colisão
      var tier = 0;
      for (var t = 0; t < rowLastEndX.length; t++) {
        if (ex - pillW / 2 > rowLastEndX[t] + 4) {
          tier = t;
          break;
        }
        tier = t;
      }

      var pillX = clamp(ex - pillW / 2, plotX, plotX + plotW - pillW);
      var pillY = plotY - (tier + 1) * (tagHeight + rowGap) - 2;
      if (pillY < 2) pillY = 2;
      rowLastEndX[tier] = pillX + pillW;

      // Linha vertical tracejada dentro do gráfico
      ctx.save();
      ctx.strokeStyle = evColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(ex, pillY + tagHeight);
      ctx.lineTo(ex, plotY + plotH);
      ctx.stroke();
      ctx.restore();

      // Tag no topo
      ctx.save();
      drawRoundedRect(ctx, pillX, pillY, pillW, tagHeight, 4);
      ctx.fillStyle = evColor;
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, pillX + pillW / 2, pillY + tagHeight / 2 + 0.5);
      ctx.restore();
    }
  }

  function drawEmptyState(ctx, plotX, plotY, plotW, plotH, theme, isCompact) {
    var cx = plotX + plotW / 2;
    var cy = plotY + plotH / 2;

    ctx.save();
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (var i = 1; i <= 3; i++) {
      var gy = plotY + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }

    // Ícone sutil de pulso cardíaco
    ctx.strokeStyle = theme.textMuted;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy - 14);
    ctx.lineTo(cx - 14, cy - 14);
    ctx.lineTo(cx - 7, cy - 28);
    ctx.lineTo(cx + 2, cy - 2);
    ctx.lineTo(cx + 10, cy - 20);
    ctx.lineTo(cx + 15, cy - 14);
    ctx.lineTo(cx + 28, cy - 14);
    ctx.stroke();

    ctx.fillStyle = theme.textSecondary;
    ctx.font = '600 ' + (isCompact ? 12 : 14) + 'px ' + FONT_SANS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Sem leituras transoperatórias registradas', cx, cy + 8);

    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 ' + (isCompact ? 10.5 : 11.5) + 'px ' + FONT_SANS;
    ctx.fillText('Adicione sinais vitais para visualizar a curva em tempo real', cx, cy + 28);
    ctx.restore();
  }

  function drawTooltip(ctx, hit, normalized, visibleSeries, plotX, plotY, plotW, plotH, themeName, theme, isCompact) {
    var r = hit.reading;
    var rows = [];

    for (var i = 0; i < SERIES_ORDER.length; i++) {
      var k = SERIES_ORDER[i];
      if (visibleSeries[k] === false) continue;
      var val = r.values[k];
      if (val === null || val === undefined) continue;
      var cfg = SERIES_CONFIG[k];
      var valStr = cfg.decimals > 0 ? val.toFixed(cfg.decimals) : String(Math.round(val));
      rows.push({
        color: getSeriesColor(cfg, themeName),
        label: cfg.label,
        valueText: valStr + ' ' + cfg.unit
      });
    }

    var nearbyEvents = [];
    for (var e = 0; e < normalized.events.length; e++) {
      if (Math.abs(normalized.events[e].minute - r.minute) <= 1.0) {
        nearbyEvents.push(normalized.events[e].label);
      }
    }

    var headerText = formatMinuteTick(r.minute) + (r.clockLabel ? '  •  ' + r.clockLabel : '');
    var fontSize = isCompact ? 10.5 : 11.5;
    var rowH = isCompact ? 16 : 18;
    var pad = 10;

    ctx.save();
    ctx.font = '700 ' + fontSize + 'px ' + FONT_SANS;
    var maxW = ctx.measureText(headerText).width;

    ctx.font = '600 ' + fontSize + 'px ' + FONT_SANS;
    for (var j = 0; j < rows.length; j++) {
      var lineW = 14 + ctx.measureText(rows[j].label + ': ' + rows[j].valueText).width;
      if (lineW > maxW) maxW = lineW;
    }

    var eventText = nearbyEvents.length > 0 ? '★ ' + nearbyEvents.join(', ') : '';
    if (eventText) {
      var evW = ctx.measureText(eventText).width;
      if (evW > maxW) maxW = evW;
    }

    var boxW = Math.min(plotW - 12, Math.max(120, maxW + pad * 2));
    var boxH = pad * 2 + 18 + rows.length * rowH + (eventText ? 18 : 0) + (rows.length === 0 ? 16 : 0);

    var boxX = hit.x + 12;
    if (boxX + boxW > plotX + plotW - 4) {
      boxX = hit.x - boxW - 12;
    }
    boxX = clamp(boxX, plotX + 4, plotX + plotW - boxW - 4);
    var boxY = clamp(plotY + 8, plotY + 4, Math.max(plotY + 4, plotY + plotH - boxH - 4));

    // Sombra suave
    ctx.shadowColor = theme.tooltipShadow;
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 8);
    ctx.fillStyle = theme.tooltipBg;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = theme.tooltipBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    var curY = boxY + pad;
    ctx.fillStyle = theme.textPrimary;
    ctx.font = '700 ' + fontSize + 'px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(headerText, boxX + pad, curY);
    curY += 18;

    if (eventText) {
      ctx.fillStyle = themeName === 'light' ? '#D97706' : '#FBBF24';
      ctx.font = '600 ' + (fontSize - 0.5) + 'px ' + FONT_SANS;
      ctx.fillText(eventText, boxX + pad, curY);
      curY += 17;
    }

    if (rows.length === 0) {
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 ' + (fontSize - 0.5) + 'px ' + FONT_SANS;
      ctx.fillText('Sem parâmetros visíveis', boxX + pad, curY);
    } else {
      for (var k = 0; k < rows.length; k++) {
        var row = rows[k];
        var dotY = curY + rowH / 2 - 1;
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.arc(boxX + pad + 4, dotY, 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = theme.textSecondary;
        ctx.font = '500 ' + fontSize + 'px ' + FONT_SANS;
        ctx.textAlign = 'left';
        ctx.fillText(row.label, boxX + pad + 13, curY);

        ctx.fillStyle = theme.textPrimary;
        ctx.font = '700 ' + fontSize + 'px ' + FONT_SANS;
        ctx.textAlign = 'right';
        ctx.fillText(row.valueText, boxX + boxW - pad, curY);

        curY += rowH;
      }
    }

    ctx.restore();
  }

  /* =========================================================================
   * 6. GERENCIADOR DE INSTÂNCIA DO GRÁFICO (HiDPI, ResizeObserver, Touch/Click)
   * ========================================================================= */

  var activeState = {
    canvas: null,
    ctx: null,
    caseData: null,
    normalized: normalizeCaseData(null),
    theme: 'dark',
    visibleSeries: {
      hr: true,
      sbp: true,
      mbp: true,
      dbp: true,
      spo2: true,
      etco2: true,
      rr: true,
      temp: true
    },
    options: {},
    activeIndex: -1,
    pinned: false,
    hitPoints: [],
    plotRect: null,
    resizeObserver: null,
    rafId: null,
    cleanupFns: []
  };

  function destroyChart() {
    if (activeState.rafId) {
      global.cancelAnimationFrame(activeState.rafId);
      activeState.rafId = null;
    }
    if (activeState.resizeObserver) {
      activeState.resizeObserver.disconnect();
      activeState.resizeObserver = null;
    }
    for (var i = 0; i < activeState.cleanupFns.length; i++) {
      try {
        activeState.cleanupFns[i]();
      } catch (_e) {}
    }
    activeState.cleanupFns = [];
    activeState.canvas = null;
    activeState.ctx = null;
    activeState.hitPoints = [];
    activeState.activeIndex = -1;
    activeState.pinned = false;
    activeState.lastCssHeight = 0;
  }

  function scheduleRedraw() {
    if (!activeState.canvas) return;
    if (activeState.rafId) return;
    activeState.rafId = global.requestAnimationFrame(function () {
      activeState.rafId = null;
      drawActiveChart();
    });
  }

  function drawActiveChart() {
    var canvas = activeState.canvas;
    if (!canvas) return;
    var ctx = activeState.ctx || canvas.getContext('2d');
    if (!ctx) return;

    var dpr = clamp(global.devicePixelRatio || 1, 1, 3);
    var prevAttrH = canvas.height;
    var rect = canvas.getBoundingClientRect();
    var rawW = rect.width || (canvas.parentElement ? canvas.parentElement.clientWidth : 0) || canvas.width || 600;
    var rawH = (activeState.options && activeState.options.height) || rect.height || (canvas.parentElement ? canvas.parentElement.clientHeight : 0) || 320;

    // Proteção contra loop de crescimento por DPR quando <canvas> está sem height CSS explícito
    if (
      dpr > 1 &&
      activeState.lastCssHeight &&
      Math.abs(rawH - prevAttrH) < 2 &&
      prevAttrH > activeState.lastCssHeight * 1.15
    ) {
      rawH = activeState.lastCssHeight;
    }

    var cssWidth = Math.max(240, rawW);
    var cssHeight = Math.max(200, rawH);
    activeState.lastCssHeight = cssHeight;

    var targetW = Math.round(cssWidth * dpr);
    var targetH = Math.round(cssHeight * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var result = renderChartToContext(ctx, cssWidth, cssHeight, activeState.normalized, {
      theme: activeState.theme,
      visibleSeries: activeState.visibleSeries,
      smooth: activeState.options.smooth !== false,
      showLegend: activeState.options.showLegend !== false,
      showHeader: Boolean(activeState.options.showHeader),
      highlightBand: activeState.options.highlightBand !== false,
      activeIndex: activeState.activeIndex,
      yScaleMode: activeState.options.yScaleMode || 'auto',
      showValues: activeState.options.showValues || 'latest',
      isExport: false
    });

    activeState.hitPoints = result.hitPoints;
    activeState.plotRect = result.plotRect;
  }

  function findNearestHitIndex(localX, localY) {
    var rect = activeState.plotRect;
    var hits = activeState.hitPoints;
    if (!rect || !hits || hits.length === 0) return -1;
    if (localY < rect.y - 14 || localY > rect.y + rect.h + 14) return -1;
    if (localX < rect.x - 24 || localX > rect.x + rect.w + 24) return -1;

    var bestIdx = -1;
    var bestDist = Infinity;
    for (var i = 0; i < hits.length; i++) {
      var dist = Math.abs(hits[i].x - localX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestDist <= 40 ? bestIdx : -1;
  }

  function attachCanvasInteractions(canvas) {
    function getLocalCoords(evt) {
      var rect = canvas.getBoundingClientRect();
      var clientX = evt.touches && evt.touches[0] ? evt.touches[0].clientX : evt.clientX;
      var clientY = evt.touches && evt.touches[0] ? evt.touches[0].clientY : evt.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    function onPointerMove(evt) {
      if (evt.pointerType === 'touch' || activeState.pinned) return;
      var pos = getLocalCoords(evt);
      var idx = findNearestHitIndex(pos.x, pos.y);
      if (idx !== activeState.activeIndex) {
        activeState.activeIndex = idx;
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'default';
        scheduleRedraw();
      }
    }

    function onPointerDown(evt) {
      var pos = getLocalCoords(evt);
      var idx = findNearestHitIndex(pos.x, pos.y);
      if (idx >= 0) {
        if (activeState.pinned && activeState.activeIndex === idx) {
          activeState.pinned = false;
          activeState.activeIndex = -1;
        } else {
          activeState.pinned = true;
          activeState.activeIndex = idx;
          if (typeof activeState.options.onSelectReading === 'function') {
            activeState.options.onSelectReading(activeState.normalized.readings[idx].raw, idx);
          }
        }
      } else {
        activeState.pinned = false;
        activeState.activeIndex = -1;
      }
      scheduleRedraw();
    }

    function onPointerLeave() {
      if (!activeState.pinned && activeState.activeIndex !== -1) {
        activeState.activeIndex = -1;
        canvas.style.cursor = 'default';
        scheduleRedraw();
      }
    }

    if (typeof global.PointerEvent !== 'undefined') {
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerleave', onPointerLeave);
      activeState.cleanupFns.push(function () {
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerleave', onPointerLeave);
      });
    } else {
      canvas.addEventListener('mousemove', onPointerMove);
      canvas.addEventListener('click', onPointerDown);
      canvas.addEventListener('mouseleave', onPointerLeave);
      activeState.cleanupFns.push(function () {
        canvas.removeEventListener('mousemove', onPointerMove);
        canvas.removeEventListener('click', onPointerDown);
        canvas.removeEventListener('mouseleave', onPointerLeave);
      });
    }

    if (typeof global.ResizeObserver !== 'undefined') {
      var ro = new global.ResizeObserver(function () {
        scheduleRedraw();
      });
      ro.observe(canvas.parentElement || canvas);
      activeState.resizeObserver = ro;
    } else {
      var onWinResize = function () {
        scheduleRedraw();
      };
      global.addEventListener('resize', onWinResize);
      activeState.cleanupFns.push(function () {
        global.removeEventListener('resize', onWinResize);
      });
    }
  }

  function initChart(canvasEl, options) {
    destroyChart();

    var canvas = typeof canvasEl === 'string' ? global.document.querySelector(canvasEl) : canvasEl;
    if (!canvas || typeof canvas.getContext !== 'function') {
      return null;
    }

    var opts = options || {};
    activeState.canvas = canvas;
    activeState.ctx = canvas.getContext('2d');
    activeState.options = opts;
    activeState.theme = opts.theme === 'light' ? 'light' : 'dark';

    if (opts.visibleSeries && typeof opts.visibleSeries === 'object') {
      setVisibleSeries(opts.visibleSeries);
    }

    if (opts.caseData) {
      activeState.caseData = opts.caseData;
      activeState.normalized = normalizeCaseData(opts.caseData);
    }

    canvas.style.touchAction = 'pan-y';
    attachCanvasInteractions(canvas);
    drawActiveChart();

    return {
      updateChart: updateChart,
      setVisibleSeries: setVisibleSeries,
      toggleSeries: toggleSeries,
      setTheme: setTheme,
      destroy: destroyChart
    };
  }

  function updateChart(caseData) {
    activeState.caseData = caseData;
    activeState.normalized = normalizeCaseData(caseData);
    if (activeState.activeIndex >= activeState.normalized.readings.length) {
      activeState.activeIndex = -1;
      activeState.pinned = false;
    }
    drawActiveChart();
  }

  function setVisibleSeries(seriesMap) {
    if (!seriesMap || typeof seriesMap !== 'object') return;
    for (var i = 0; i < SERIES_ORDER.length; i++) {
      var k = SERIES_ORDER[i];
      if (seriesMap[k] !== undefined) {
        activeState.visibleSeries[k] = Boolean(seriesMap[k]);
      }
    }
    drawActiveChart();
  }

  function toggleSeries(seriesKey) {
    if (!SERIES_CONFIG[seriesKey]) return true;
    activeState.visibleSeries[seriesKey] = activeState.visibleSeries[seriesKey] === false;
    drawActiveChart();
    return activeState.visibleSeries[seriesKey];
  }

  function getVisibleSeries() {
    var copy = {};
    for (var i = 0; i < SERIES_ORDER.length; i++) {
      var k = SERIES_ORDER[i];
      copy[k] = activeState.visibleSeries[k] !== false;
    }
    return copy;
  }

  function setTheme(themeName) {
    activeState.theme = themeName === 'light' ? 'light' : 'dark';
    drawActiveChart();
  }

  function setChartOptions(partial) {
    if (!partial || typeof partial !== 'object') return;
    for (var k in partial) {
      if (Object.prototype.hasOwnProperty.call(partial, k)) {
        activeState.options[k] = partial[k];
      }
    }
    drawActiveChart();
  }

  /* =========================================================================
   * 7. EXPORTAÇÃO DE IMAGEM EM ALTA RESOLUÇÃO (PARA PDF & DOCX)
   * ========================================================================= */

  function exportChartImage(caseData, options) {
    var opts = options || {};
    var width = Math.max(400, Number(opts.width) || 1200);
    var height = Math.max(240, Number(opts.height) || 560);
    var themeName = opts.theme === 'dark' ? 'dark' : 'light';
    var quality = typeof opts.quality === 'number' ? clamp(opts.quality, 0.5, 1) : 0.94;
    var visibleSeries = opts.visibleSeries || getVisibleSeries();

    var offscreen = global.document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    var ctx = offscreen.getContext('2d');

    var normalized = normalizeCaseData(caseData || activeState.caseData);

    renderChartToContext(ctx, width, height, normalized, {
      theme: themeName,
      visibleSeries: visibleSeries,
      smooth: opts.smooth !== false,
      showLegend: opts.showLegend !== false,
      showHeader: opts.showHeader !== false,
      highlightBand: opts.highlightBand !== false,
      activeIndex: -1,
      yScaleMode: opts.yScaleMode || 'auto',
      showValues: opts.showValues || 'latest',
      isExport: true
    });

    var pngDataUrl = offscreen.toDataURL('image/png');
    var jpegDataUrl = offscreen.toDataURL('image/jpeg', quality);

    return {
      pngDataUrl: pngDataUrl,
      jpegDataUrl: jpegDataUrl,
      width: width,
      height: height
    };
  }

  /* =========================================================================
   * 8. API PÚBLICA EM window.AV.Monitor
   * ========================================================================= */

  AV.Monitor = {
    SERIES_ORDER: SERIES_ORDER,
    SERIES_CONFIG: SERIES_CONFIG,
    EVENT_STYLES: EVENT_STYLES,
    DEFAULT_SPECIES_RANGES: DEFAULT_SPECIES_RANGES,

    initChart: initChart,
    updateChart: updateChart,
    setVisibleSeries: setVisibleSeries,
    toggleSeries: toggleSeries,
    getVisibleSeries: getVisibleSeries,
    setTheme: setTheme,
    setChartOptions: setChartOptions,
    destroyChart: destroyChart,
    exportChartImage: exportChartImage,

    getElapsedMs: getElapsedMs,
    formatTimer: formatTimer,
    formatElapsedFrom: formatElapsedFrom,
    formatClockTime: formatClockTime,
    createTimer: createTimer,

    evaluateAlerts: evaluateAlerts,
    getSpeciesRange: getSpeciesRange
  };
})(window);
