/**
 * AnestesioVolante - ExportPDF (100% Offline Pure JS PDF 1.4 Binary Builder)
 * Gera arquivos .pdf reais e válidos com Uint8Array, WinAnsiEncoding (acentos PT-BR),
 * múltiplas páginas A4 automáticas, tabelas estilizadas, badges ASA e JPEG /DCTDecode.
 * Zero dependências externas / sem ES modules.
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  // =========================================================================
  // Utilitários de Dados & Formatação
  // =========================================================================

  function str(val, fallback) {
    if (val === null || val === undefined) return fallback !== undefined ? fallback : '';
    var s = String(val).trim();
    return s.length ? s : (fallback !== undefined ? fallback : '');
  }

  function numStr(val, decimals, suffix) {
    if (val === null || val === undefined || val === '') return '-';
    var n = Number(val);
    if (isNaN(n)) return str(val, '-');
    var formatted = typeof decimals === 'number' ? n.toFixed(decimals).replace(/\.0+$/, '') : String(n);
    return suffix ? (formatted + ' ' + suffix) : formatted;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatDateBR(val) {
    if (!val) {
      var now = new Date();
      return pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear();
    }
    var s = String(val).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    return s;
  }

  function sanitizeFilename(name) {
    var base = String(name || 'ficha-anestesica');
    if (base.normalize) {
      base = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return base.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'ficha-anestesica';
  }

  // =========================================================================
  // Conversor Unicode -> WinAnsi (Windows-1252) para Fontes Nativas PDF
  // =========================================================================

  var WINANSI_EXT = {
    0x20AC: 0x80, // €
    0x201A: 0x82, // ‚
    0x0192: 0x83, // ƒ
    0x201E: 0x84, // „
    0x2026: 0x85, // …
    0x2020: 0x86, // †
    0x2021: 0x87, // ‡
    0x02C6: 0x88, // ˆ
    0x2030: 0x89, // ‰
    0x0160: 0x8A, // Š
    0x2039: 0x8B, // ‹
    0x0152: 0x8C, // Œ
    0x017D: 0x8E, // Ž
    0x2018: 0x91, // ‘
    0x2019: 0x92, // ’
    0x201C: 0x93, // “
    0x201D: 0x94, // ”
    0x2022: 0x95, // •
    0x2013: 0x96, // –
    0x2014: 0x97, // —
    0x02DC: 0x98, // ˜
    0x2122: 0x99, // ™
    0x0161: 0x9A, // š
    0x203A: 0x9B, // ›
    0x0153: 0x9C, // œ
    0x017E: 0x9E, // ž
    0x0178: 0x9F  // Ÿ
  };

  function normalizeForPdf(text) {
    return String(text == null ? '' : text)
      .replace(/\u2080/g, '0')
      .replace(/\u2081/g, '1')
      .replace(/\u2082/g, '2') // SpO₂ -> SpO2, EtCO₂ -> EtCO2
      .replace(/\u2083/g, '3')
      .replace(/\u2084/g, '4')
      .replace(/\u2085/g, '5')
      .replace(/\u2086/g, '6')
      .replace(/\u2087/g, '7')
      .replace(/\u2088/g, '8')
      .replace(/\u2089/g, '9')
      .replace(/\u2192/g, '->')
      .replace(/\u2190/g, '<-')
      .replace(/\u2265/g, '>=')
      .replace(/\u2264/g, '<=')
      .replace(/\u2248/g, '~')
      .replace(/[\u2713\u2714]/g, 'OK')
      .replace(/[\uFE0E\uFE0F]/g, '')
      .replace(/\t/g, '  ');
  }

  function charToWinAnsiByte(code) {
    if (code >= 0x20 && code <= 0x7E) return code;
    if (code >= 0xA0 && code <= 0xFF) return code;
    if (WINANSI_EXT[code] !== undefined) return WINANSI_EXT[code];
    return 0x3F; // '?'
  }

  function toWinAnsiLiteralBytes(text) {
    var clean = normalizeForPdf(text);
    var out = [0x28]; // '('
    for (var i = 0; i < clean.length; i++) {
      var code = clean.charCodeAt(i);
      if (code === 0x0A || code === 0x0D) {
        out.push(0x20);
        continue;
      }
      // Pula surrogate pair baixo (emojis etc.)
      if (code >= 0xD800 && code <= 0xDBFF) {
        if (i + 1 < clean.length) i++;
        out.push(0x3F);
        continue;
      }
      var b = charToWinAnsiByte(code);
      if (b === 0x28 || b === 0x29 || b === 0x5C) { // '(', ')', '\'
        out.push(0x5C);
      }
      out.push(b);
    }
    out.push(0x29); // ')'
    return new Uint8Array(out);
  }

  function asciiToBytes(s) {
    var bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) {
      bytes[i] = s.charCodeAt(i) & 0xFF;
    }
    return bytes;
  }

  // =========================================================================
  // Métricas de Fonte Helvetica / Helvetica-Bold & Quebra de Linha (wrapText)
  // =========================================================================

  // Larguras Adobe AFM (1/1000 em) para ASCII 32..126
  var HELV_WIDTHS = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
  ];

  var HELV_BOLD_WIDTHS = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584
  ];

  function baseLatinCode(code) {
    if (code >= 0xC0 && code <= 0xC5) return 65; // A
    if (code === 0xC7) return 67; // C
    if (code >= 0xC8 && code <= 0xCB) return 69; // E
    if (code >= 0xCC && code <= 0xCF) return 73; // I
    if (code === 0xD1) return 78; // N
    if (code >= 0xD2 && code <= 0xD6) return 79; // O
    if (code >= 0xD9 && code <= 0xDC) return 85; // U
    if (code >= 0xE0 && code <= 0xE5) return 97; // a
    if (code === 0xE7) return 99; // c
    if (code >= 0xE8 && code <= 0xEB) return 101; // e
    if (code >= 0xEC && code <= 0xEF) return 105; // i
    if (code === 0xF1) return 110; // n
    if (code >= 0xF2 && code <= 0xF6) return 111; // o
    if (code >= 0xF9 && code <= 0xFC) return 117; // u
    return code;
  }

  function charWidthUnits(code, bold) {
    if (code === 0x2014) return 1000; // —
    if (code === 0x2013) return 556;  // –
    if (code === 0x2022) return 350;  // •
    if (code === 0x2026) return 1000; // …
    if (code === 0x00B0) return 400;  // °
    if (code === 0x00BA || code === 0x00AA) return 365; // º ª
    if (code === 0x00B2 || code === 0x00B3) return 333; // ² ³
    if (code === 0x00B5) return 556;  // µ
    if (code === 0x00B1) return 584;  // ±

    var mapped = baseLatinCode(code);
    if (mapped >= 32 && mapped <= 126) {
      return (bold ? HELV_BOLD_WIDTHS : HELV_WIDTHS)[mapped - 32];
    }
    return 556;
  }

  function measureText(text, fontSize, bold) {
    var clean = normalizeForPdf(text);
    var units = 0;
    for (var i = 0; i < clean.length; i++) {
      units += charWidthUnits(clean.charCodeAt(i), bold);
    }
    return (units / 1000) * fontSize;
  }

  function wrapText(text, maxWidth, fontSize, bold) {
    var clean = normalizeForPdf(text);
    if (!clean) return [''];
    var paragraphs = clean.split(/\r?\n/);
    var lines = [];

    for (var p = 0; p < paragraphs.length; p++) {
      var para = paragraphs[p].trim();
      if (!para) {
        lines.push('');
        continue;
      }
      var words = para.split(/\s+/);
      var current = '';

      for (var w = 0; w < words.length; w++) {
        var word = words[w];
        var candidate = current ? (current + ' ' + word) : word;
        if (measureText(candidate, fontSize, bold) <= maxWidth) {
          current = candidate;
        } else {
          if (current) {
            lines.push(current);
            current = '';
          }
          // Se uma palavra única for maior que maxWidth, quebra por caractere
          if (measureText(word, fontSize, bold) > maxWidth) {
            var chunk = '';
            for (var c = 0; c < word.length; c++) {
              var nextChunk = chunk + word.charAt(c);
              if (measureText(nextChunk, fontSize, bold) > maxWidth && chunk) {
                lines.push(chunk);
                chunk = word.charAt(c);
              } else {
                chunk = nextChunk;
              }
            }
            current = chunk;
          } else {
            current = word;
          }
        }
      }
      if (current) lines.push(current);
    }
    return lines.length ? lines : [''];
  }

  // =========================================================================
  // Buffer de Stream de Página (suporta ASCII + bytes WinAnsi brutos)
  // =========================================================================

  function ByteChunkBuilder() {
    this._chunks = [];
    this._length = 0;
  }

  ByteChunkBuilder.prototype.pushAscii = function (s) {
    if (!s) return;
    var b = asciiToBytes(s);
    this._chunks.push(b);
    this._length += b.length;
  };

  ByteChunkBuilder.prototype.pushBytes = function (u8) {
    if (!u8 || !u8.length) return;
    this._chunks.push(u8);
    this._length += u8.length;
  };

  ByteChunkBuilder.prototype.toUint8Array = function () {
    var out = new Uint8Array(this._length);
    var off = 0;
    for (var i = 0; i < this._chunks.length; i++) {
      var c = this._chunks[i];
      out.set(c, off);
      off += c.length;
    }
    return out;
  };

  // =========================================================================
  // Decodificação e Parser de JPEG (SOF0/SOF2 -> Width, Height, ColorSpace)
  // =========================================================================

  function decodeJpegDataUrl(input) {
    if (!input) return null;
    var dataUrl = typeof input === 'string' ? input : input.dataUrl;
    var hintW = (typeof input === 'object' && input.width) ? Number(input.width) : 0;
    var hintH = (typeof input === 'object' && input.height) ? Number(input.height) : 0;

    if (!dataUrl || typeof dataUrl !== 'string') return null;
    var trimmed = dataUrl.trim();
    if (!trimmed) return null;

    var b64 = trimmed;
    var match = trimmed.match(/^data:image\/(jpe?g);base64,(.+)$/i);
    if (match) {
      b64 = match[2];
    } else if (trimmed.indexOf('data:') === 0) {
      // Não é JPEG (ex.: PNG passado sem conversão)
      return null;
    }

    try {
      var bin = global.atob(b64.replace(/\s+/g, ''));
      var len = bin.length;
      if (len < 16) return null;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) {
        bytes[i] = bin.charCodeAt(i);
      }

      // Verifica marcador SOI JPEG (FF D8)
      if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;

      var info = parseJpegSof(bytes);
      var w = (info && info.width) ? info.width : hintW;
      var h = (info && info.height) ? info.height : hintH;
      var comps = (info && info.components) ? info.components : 3;

      if (!w || !h) return null;

      var colorSpace = '/DeviceRGB';
      if (comps === 1) colorSpace = '/DeviceGray';
      else if (comps === 4) colorSpace = '/DeviceCMYK';

      return {
        bytes: bytes,
        width: w,
        height: h,
        colorSpace: colorSpace
      };
    } catch (e) {
      return null;
    }
  }

  function parseJpegSof(bytes) {
    var pos = 2;
    while (pos + 3 < bytes.length) {
      if (bytes[pos] !== 0xFF) {
        pos++;
        continue;
      }
      while (pos < bytes.length && bytes[pos] === 0xFF) pos++;
      if (pos >= bytes.length) break;
      var marker = bytes[pos++];

      // Marcadores sem payload
      if (marker === 0xD8 || marker === 0xD9 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
        continue;
      }
      // SOS (Start of Scan): dados comprimidos começam logo após o cabeçalho SOS
      if (marker === 0xDA) break;

      if (pos + 2 > bytes.length) break;
      var segLen = (bytes[pos] << 8) | bytes[pos + 1];
      if (segLen < 2 || pos + segLen > bytes.length) break;

      var isSOF = (
        (marker >= 0xC0 && marker <= 0xC3) ||
        (marker >= 0xC5 && marker <= 0xC7) ||
        (marker >= 0xC9 && marker <= 0xCB) ||
        (marker >= 0xCD && marker <= 0xCF)
      );

      if (isSOF && segLen >= 8) {
        var height = (bytes[pos + 3] << 8) | bytes[pos + 4];
        var width = (bytes[pos + 5] << 8) | bytes[pos + 6];
        var components = bytes[pos + 7];
        if (width > 0 && height > 0) {
          return { width: width, height: height, components: components };
        }
      }
      pos += segLen;
    }
    return null;
  }

  // =========================================================================
  // Normalização de Dados do Caso
  // =========================================================================

  function normalizeData(caseData, settings) {
    var c = caseData || {};
    var s = settings || {};
    var p = c.patient || c.paciente || c;
    var pre = c.preAnesthetic || c.preAnestesico || c.assessment || c.avaliacao || c;
    var post = c.postOp || c.posOperatorio || c.recovery || {};

    var brandName = str(s.brandName || s.serviceName || s.nomeServico, 'AnestesioVolante');
    var anesthetist = str(s.anesthetistName || s.anestesista || s.vetName || s.veterinario || c.anesthetist, 'Médico Veterinário Anestesista');
    var crmv = str(s.crmv || s.anesthetistCrmv || s.registro || c.crmv, '');
    var clinic = str(c.clinic || c.hospital || c.clinica || p.clinicName || s.clinicName || s.hospital || s.clinica, 'Serviço Volante');
    var dateStr = formatDateBR(c.date || c.data || c.createdAt);
    var monArr = Array.isArray(c.monitoring) ? c.monitoring : [];
    var autoStart = monArr.length ? (monArr[0].time || '-') : '-';
    var autoEnd = monArr.length ? (monArr[monArr.length - 1].time || '-') : '-';
    var startTime = str(c.startTime || c.horaInicio || c.inicio, autoStart);
    var endTime = str(c.endTime || c.horaFim || c.fim, autoEnd);
    var duration = str(c.duration || c.duracao, monArr.length && monArr[monArr.length - 1].elapsedMin != null ? (monArr[monArr.length - 1].elapsedMin + ' min') : '');
    var status = str(c.status, 'Finalizado');

    var asaRaw = str(pre.asa || pre.asaClass || pre.classificacaoAsa || c.asa, 'N/I');
    var asaClean = asaRaw.toUpperCase().indexOf('ASA') === 0 ? asaRaw.toUpperCase() : ('ASA ' + asaRaw.toUpperCase());
    if (asaRaw === 'N/I') asaClean = 'ASA N/I';
    var isEmergency = !!(pre.emergency || pre.emergencia || pre.isEmergency || pre.asaEmergency || c.emergency || /\bE\b/.test(asaClean));
    if (isEmergency && !/E$/.test(asaClean) && asaClean !== 'ASA N/I') {
      asaClean += 'E';
    }

    var fastingStr = str(pre.fasting || pre.jejum, '');
    if (!fastingStr && pre.fastingHours) {
      fastingStr = str(pre.fastingHours) + 'h';
    }
    if (!fastingStr && (pre.fastingFood || pre.fastingWater || pre.jejumSolido || pre.jejumHidrico)) {
      fastingStr = 'Sólidos: ' + str(pre.fastingFood || pre.jejumSolido, '-') +
        ' | Hídrico: ' + str(pre.fastingWater || pre.jejumHidrico, '-');
    }

    var bv = pre.baselineVitals || {};
    var bpBasal = str(pre.baselineBP || pre.paBasal, '');
    if (!bpBasal && (bv.sbp || bv.mbp || bv.dbp)) {
      bpBasal = (bv.sbp || '-') + '/' + (bv.mbp || '-') + '/' + (bv.dbp || '-') + ' mmHg';
    }
    var comorbRaw = pre.comorbidities || pre.comorbidades;
    var comorbStr = 'Nenhuma relatada';
    if (Array.isArray(comorbRaw) && comorbRaw.length) {
      var listRef = (AV.DB && Array.isArray(AV.DB.COMORBIDITIES_LIST)) ? AV.DB.COMORBIDITIES_LIST : [];
      comorbStr = comorbRaw.map(function (cid) {
        for (var ci = 0; ci < listRef.length; ci++) {
          if (listRef[ci].id === cid) return listRef[ci].label;
        }
        return str(cid, '');
      }).filter(Boolean).join(', ') || 'Nenhuma relatada';
    } else if (comorbRaw && typeof comorbRaw === 'string') {
      comorbStr = comorbRaw;
    }

    var airInfo = [];
    if (pre.airway || pre.viaAerea || p.airway) airInfo.push(str(pre.airway || pre.viaAerea || p.airway));
    if (pre.ettSize || pre.tubo || pre.sonda || p.ettSize) airInfo.push('Tubo/TET: ' + str(pre.ettSize || pre.tubo || pre.sonda || p.ettSize));
    if (pre.circuit || pre.circuito || p.circuit) airInfo.push('Circuito: ' + str(pre.circuit || pre.circuito || p.circuit));

    return {
      header: {
        brandName: brandName,
        anesthetist: anesthetist,
        crmv: crmv,
        clinic: clinic,
        date: dateStr,
        startTime: startTime,
        endTime: endTime,
        duration: duration,
        status: status
      },
      patient: {
        name: str(p.name || p.nome, 'Não informado'),
        species: str(p.species || p.especie, '-'),
        breed: str(p.breed || p.raca, '-'),
        sex: str(p.sex || p.sexo, '-') + (p.neutered || p.castrado ? ' (Castrado)' : ''),
        age: str(p.age || p.idade, '-'),
        weight: numStr(p.weight != null ? p.weight : (p.peso != null ? p.peso : p.weightKg), 2, 'kg'),
        owner: str(p.ownerName || p.tutor || p.proprietario || c.tutor, '-'),
        ownerPhone: str(p.ownerPhone || p.telefoneTutor || c.telefoneTutor, '-'),
        procedure: str(c.procedure || c.procedimento || p.procedure || p.procedimento, 'Não informado'),
        surgeon: str(c.surgeon || c.cirurgiao || p.surgeon || p.veterinarian, '-')
      },
      preAnesthetic: {
        asaLabel: asaClean,
        isEmergency: isEmergency,
        fasting: fastingStr || '-',
        hydration: str(pre.hydration || pre.hidratacao, '-'),
        mucous: str(pre.mucousMembranes || pre.mucosas || bv.mucosa, '-'),
        tpc: str(pre.tpc || pre.crt || bv.tpc, '-'),
        auscultation: str(pre.auscultation || pre.ausculta, '-'),
        baselineHR: numStr(pre.baselineHR || pre.fcBasal || bv.hr, 0, 'bpm'),
        baselineRR: numStr(pre.baselineRR || pre.frBasal || bv.rr, 0, 'mpm'),
        baselineBP: bpBasal || '-',
        baselineTemp: numStr(pre.baselineTemp || pre.tempBasal || bv.temp, 1, '°C'),
        glucose: str(pre.glucose || pre.glicemia || p.glucose, '-'),
        airway: airInfo.length ? airInfo.join(' | ') : '-',
        comorbidities: comorbStr,
        allergies: str(pre.allergies || pre.alergias, 'Nenhuma conhecida'),
        exams: str(pre.exams || pre.exames, '-'),
        notes: str(pre.riskNotes || pre.observacoesPre || pre.preAnestheticNotes || pre.notes, '')
      },
      drugs: normalizeDrugs(c),
      monitoring: normalizeMonitoring(c),
      events: normalizeEvents(c),
      postOp: {
        recovery: str(typeof post === 'string' ? post : (post.recovery || post.recuperacao || c.recoveryQuality), '-'),
        painScore: str(post.painScore || post.escoreDor || c.painScore, '-'),
        analgesia: str(post.analgesia || post.analgesiaPos || c.postOpAnalgesia, '-'),
        discharge: str(post.dischargeNotes || post.recomendacoes || c.dischargeNotes, '-'),
        notes: str(post.notes || post.observacoes || c.notes || c.observations || c.observacoes, 'Sem intercorrências adicionais registradas.')
      }
    };
  }

  function mapPhaseKey(rawPhase) {
    var p = str(rawPhase, '').toLowerCase();
    if (/mpa|pre|pré/.test(p)) return 'MPA';
    if (/indu/.test(p)) return 'INDUCAO';
    if (/cri|infus|cont[ií]n/.test(p)) return 'CRI';
    return 'MANUTENCAO';
  }

  function formatDrugItem(d) {
    var doseVal = d.dose != null && d.dose !== '' ? String(d.dose) : '-';
    var doseUnit = str(d.doseUnit || d.unidadeDose || d.unit, '');
    if (doseVal !== '-' && doseUnit && doseVal.indexOf(doseUnit) === -1) {
      doseVal += ' ' + doseUnit;
    }
    var volParts = [];
    var vol = d.volume != null ? d.volume : (d.volumeMl != null ? d.volumeMl : d.ml);
    var rate = d.targetFlowMlH != null && d.bagVolumeMl ? d.targetFlowMlH : (d.rate != null ? d.rate : (d.taxa != null ? d.taxa : d.rateMlH));
    if (vol !== undefined && vol !== null && vol !== '' && Number(vol) > 0) volParts.push(numStr(vol, 2, 'mL'));
    if (d.addDrugMl != null && Number(d.addDrugMl) > 0 && d.bagVolumeMl) volParts.push('Aspirar ' + numStr(d.addDrugMl, 2, 'mL') + ' (Ser. ' + d.bagVolumeMl + ' mL)');
    if (rate !== undefined && rate !== null && rate !== '' && Number(rate) > 0) volParts.push(numStr(rate, 2, 'mL/h'));

    var concStr = str(d.concentration || d.concentracao || d.conc, '');
    if (!concStr && d.concentrationMgMl != null && Number(d.concentrationMgMl) > 0) {
      concStr = numStr(d.concentrationMgMl, 2, 'mg/mL');
    }

    return {
      name: str(d.name || d.drug || d.farmaco || d.medication, '-'),
      concentration: concStr || '-',
      dose: doseVal,
      route: str(d.route || d.via, '-'),
      volumeRate: volParts.length ? volParts.join(' / ') : '-',
      time: str(d.time || d.horario || d.hora, '-'),
      notes: str(d.notes || d.obs || d.observacoes, '-')
    };
  }

  function normalizeDrugs(c) {
    var groups = { MPA: [], INDUCAO: [], CRI: [], MANUTENCAO: [] };
    var raw = c.drugs || c.medications || c.farmacos || c.protocol || c.protocolo;
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        if (!raw[i]) continue;
        groups[mapPhaseKey(raw[i].phase || raw[i].fase || raw[i].category || raw[i].categoria || raw[i].group)].push(formatDrugItem(raw[i]));
      }
    } else if (raw && typeof raw === 'object') {
      var keys = Object.keys(raw);
      for (var k = 0; k < keys.length; k++) {
        var arr = raw[keys[k]];
        if (Array.isArray(arr)) {
          var gKey = mapPhaseKey(keys[k]);
          for (var j = 0; j < arr.length; j++) {
            if (arr[j]) groups[gKey].push(formatDrugItem(arr[j]));
          }
        }
      }
    }
    return [
      { key: 'MPA', title: 'MPA (Medicação Pré-Anestésica)', items: groups.MPA },
      { key: 'INDUCAO', title: 'Indução Anestésica', items: groups.INDUCAO },
      { key: 'CRI', title: 'Infusão Contínua (CRI) & Analgesia', items: groups.CRI },
      { key: 'MANUTENCAO', title: 'Manutenção / Bloqueios / Outros', items: groups.MANUTENCAO }
    ];
  }

  function normalizeMonitoring(c) {
    var arr = c.monitoring || c.monitoramento || c.records || c.vitals || c.parametros || [];
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i];
      if (!r) continue;
      var pas = r.pas != null ? r.pas : (r.sbp != null ? r.sbp : r.paSistolica);
      var pam = r.pam != null ? r.pam : (r.mbp != null ? r.mbp : (r.map != null ? r.map : r.paMedia));
      var pad = r.pad != null ? r.pad : (r.dbp != null ? r.dbp : r.paDiastolica);
      var paStr = '-';
      if (pas != null || pam != null || pad != null) {
        paStr = (pas != null ? pas : '-') + '/' + (pam != null ? pam : '-') + '/' + (pad != null ? pad : '-');
      } else if (r.bp || r.pa) {
        paStr = str(r.bp || r.pa, '-');
      }
      out.push({
        time: str(r.time || r.hora || r.horario, '-'),
        min: r.elapsed != null ? String(r.elapsed) : (r.elapsedMin != null ? String(r.elapsedMin) : (r.min != null ? String(r.min) : (r.minutes != null ? String(r.minutes) : '-'))),
        hr: r.hr != null ? String(r.hr) : (r.fc != null ? String(r.fc) : '-'),
        rr: r.rr != null ? String(r.rr) : (r.fr != null ? String(r.fr) : '-'),
        bp: paStr,
        spo2: r.spo2 != null ? String(r.spo2) : (r.spO2 != null ? String(r.spO2) : '-'),
        etco2: r.etco2 != null ? String(r.etco2) : (r.etCO2 != null ? String(r.etCO2) : '-'),
        temp: r.temp != null ? numStr(r.temp, 1, '') : (r.temperature != null ? numStr(r.temperature, 1, '') : '-'),
        vap: r.vap != null ? String(r.vap) : (r.vaporizerPct != null ? String(r.vaporizerPct) : (r.vaporizer != null ? String(r.vaporizer) : (r.agentPct != null ? String(r.agentPct) : '-'))),
        plane: str(r.plane || r.plano, '-'),
        notes: str(r.notes || r.obs || r.observacoes, '')
      });
    }
    return out;
  }

  function normalizeEvents(c) {
    var arr = c.events || c.eventos || [];
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var ev = arr[i];
      if (!ev) continue;
      out.push({
        time: str(ev.time || ev.hora || ev.horario, '-'),
        min: ev.elapsed != null ? String(ev.elapsed) : (ev.elapsedMin != null ? String(ev.elapsedMin) : (ev.min != null ? String(ev.min) : '-')),
        type: str(ev.type || ev.tipo || ev.category, 'Evento'),
        description: str(ev.description || ev.descricao || ev.label || ev.title || ev.obs, '-')
      });
    }
    return out;
  }

  // =========================================================================
  // Motor de Desenho Vetorial & Paginação A4 (PDF 1.4)
  // =========================================================================

  var PAGE_W = 595.28;
  var PAGE_H = 841.89;
  var MARGIN_L = 34;
  var MARGIN_R = 34;
  var CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R; // 527.28 pt
  var MIN_Y = 44;

  var RGB = {
    TEAL: [0.059, 0.463, 0.431],       // #0F766E
    TEAL_DARK: [0.067, 0.369, 0.349],  // #115E59
    TEAL_SOFT: [0.941, 0.992, 0.980],  // #F0FDFA
    TEAL_BADGE: [0.800, 0.984, 0.945], // #CCFBF1
    LABEL_BG: [0.933, 0.949, 0.965],   // #EEF2F6
    ZEBRA_BG: [0.973, 0.980, 0.988],   // #F8FAFC
    BORDER: [0.796, 0.835, 0.882],     // #CBD5E1
    TEXT: [0.059, 0.090, 0.165],       // #0F172A
    MUTED: [0.278, 0.333, 0.412],      // #475569
    WHITE: [1, 1, 1],
    RED: [0.863, 0.149, 0.149]
  };

  function getAsaRgb(asaLabel, isEmergency) {
    if (isEmergency) return { bg: [0.996, 0.886, 0.886], fg: [0.725, 0.110, 0.110], border: [0.988, 0.647, 0.647] };
    if (/V\b/.test(asaLabel)) return { bg: [0.996, 0.792, 0.792], fg: [0.498, 0.114, 0.114], border: [0.973, 0.443, 0.443] };
    if (/IV\b/.test(asaLabel)) return { bg: [0.996, 0.886, 0.886], fg: [0.725, 0.110, 0.110], border: [0.988, 0.647, 0.647] };
    if (/III\b/.test(asaLabel)) return { bg: [0.996, 0.953, 0.780], fg: [0.706, 0.325, 0.035], border: [0.988, 0.827, 0.302] };
    if (/II\b/.test(asaLabel)) return { bg: [0.878, 0.949, 0.996], fg: [0.012, 0.412, 0.631], border: [0.490, 0.827, 0.988] };
    if (/I\b/.test(asaLabel)) return { bg: [0.863, 0.988, 0.906], fg: [0.082, 0.502, 0.239], border: [0.525, 0.937, 0.675] };
    return { bg: [0.945, 0.961, 0.976], fg: [0.200, 0.255, 0.333], border: [0.796, 0.835, 0.882] };
  }

  function fNum(n) {
    return Number(n).toFixed(2);
  }

  function rgbFill(c) {
    return fNum(c[0]) + ' ' + fNum(c[1]) + ' ' + fNum(c[2]) + ' rg\n';
  }

  function rgbStroke(c) {
    return fNum(c[0]) + ' ' + fNum(c[1]) + ' ' + fNum(c[2]) + ' RG\n';
  }

  function PdfDocBuilder(data, jpegInfo) {
    this.data = data;
    this.jpegInfo = jpegInfo;
    this.pages = [];
    this.current = null;
    this.y = PAGE_H - 34;
    this._startPage(true);
  }

  PdfDocBuilder.prototype._startPage = function (isFirst) {
    this.current = new ByteChunkBuilder();
    this.pages.push({ stream: this.current, hasImage: false });

    if (isFirst) {
      this._drawFirstPageBanner();
    } else {
      this._drawContinuationHeader();
    }
  };

  PdfDocBuilder.prototype._drawFirstPageBanner = function () {
    var d = this.data;
    var topY = PAGE_H - 28;
    var bannerH = 62;
    var bottomY = topY - bannerH;

    // Caixa principal teal #0F766E
    this.fillRect(MARGIN_L, bottomY, CONTENT_W, bannerH, RGB.TEAL);

    // Lado esquerdo: Marca, Título, Anestesista
    this.drawText(d.header.brandName, MARGIN_L + 12, topY - 21, 15, true, RGB.WHITE);
    this.drawText('FICHA ANESTÉSICA VETERINÁRIA', MARGIN_L + 12, topY - 34, 8, true, RGB.TEAL_BADGE);
    var crmvPart = d.header.crmv ? (' • CRMV: ' + d.header.crmv) : '';
    this.drawText('Anestesista: ' + d.header.anesthetist + crmvPart, MARGIN_L + 12, topY - 50, 8.5, false, RGB.WHITE);

    // Lado direito: Clínica, Data/Hora, Badge Status
    var rightX = MARGIN_L + CONTENT_W - 12;
    this.drawTextRight('Clínica: ' + d.header.clinic, rightX, topY - 19, 8.5, true, RGB.WHITE);
    var durPart = d.header.duration ? (' (' + d.header.duration + ')') : '';
    this.drawTextRight('Data: ' + d.header.date + '  |  ' + d.header.startTime + ' - ' + d.header.endTime + durPart, rightX, topY - 33, 8, false, RGB.TEAL_BADGE);

    var statusText = 'STATUS: ' + d.header.status.toUpperCase();
    var badgeW = measureText(statusText, 7.5, true) + 14;
    var badgeH = 14;
    this.fillRect(rightX - badgeW, topY - 54, badgeW, badgeH, RGB.TEAL_BADGE);
    this.drawTextCenter(statusText, rightX - badgeW / 2, topY - 49.5, 7.5, true, RGB.TEAL_DARK);

    this.y = bottomY - 14;
  };

  PdfDocBuilder.prototype._drawContinuationHeader = function () {
    var d = this.data;
    var topY = PAGE_H - 26;
    var h = 22;
    var bottomY = topY - h;

    this.fillRect(MARGIN_L, bottomY, CONTENT_W, h, RGB.TEAL_SOFT);
    this.strokeRect(MARGIN_L, bottomY, CONTENT_W, h, RGB.TEAL, 0.6);
    this.drawText(d.header.brandName + '  |  Paciente: ' + d.patient.name, MARGIN_L + 8, bottomY + 7.5, 8, true, RGB.TEAL_DARK);
    this.drawTextRight(d.patient.procedure + '  •  ' + d.header.date, MARGIN_L + CONTENT_W - 8, bottomY + 7.5, 7.5, false, RGB.MUTED);

    this.y = bottomY - 12;
  };

  PdfDocBuilder.prototype.ensureSpace = function (neededH, onNewPage) {
    if (this.y - neededH < MIN_Y) {
      this._startPage(false);
      if (typeof onNewPage === 'function') {
        onNewPage();
      }
      return true;
    }
    return false;
  };

  PdfDocBuilder.prototype.fillRect = function (x, y, w, h, color) {
    this.current.pushAscii(
      'q\n' + rgbFill(color) +
      fNum(x) + ' ' + fNum(y) + ' ' + fNum(w) + ' ' + fNum(h) + ' re f\nQ\n'
    );
  };

  PdfDocBuilder.prototype.strokeRect = function (x, y, w, h, color, lineW) {
    this.current.pushAscii(
      'q\n' + rgbStroke(color) + fNum(lineW || 0.5) + ' w\n' +
      fNum(x) + ' ' + fNum(y) + ' ' + fNum(w) + ' ' + fNum(h) + ' re S\nQ\n'
    );
  };

  PdfDocBuilder.prototype.drawLine = function (x1, y1, x2, y2, color, lineW) {
    this.current.pushAscii(
      'q\n' + rgbStroke(color) + fNum(lineW || 0.5) + ' w\n' +
      fNum(x1) + ' ' + fNum(y1) + ' m ' + fNum(x2) + ' ' + fNum(y2) + ' l S\nQ\n'
    );
  };

  PdfDocBuilder.prototype.drawText = function (text, x, y, size, bold, color, italic) {
    var fontName = bold ? '/F2' : (italic ? '/F3' : '/F1');
    this.current.pushAscii(
      'BT\n' + rgbFill(color || RGB.TEXT) +
      fontName + ' ' + fNum(size) + ' Tf\n' +
      '1 0 0 1 ' + fNum(x) + ' ' + fNum(y) + ' Tm\n'
    );
    this.current.pushBytes(toWinAnsiLiteralBytes(text));
    this.current.pushAscii(' Tj\nET\n');
  };

  PdfDocBuilder.prototype.drawTextRight = function (text, rightX, y, size, bold, color, italic) {
    var w = measureText(text, size, bold);
    this.drawText(text, rightX - w, y, size, bold, color, italic);
  };

  PdfDocBuilder.prototype.drawTextCenter = function (text, centerX, y, size, bold, color, italic) {
    var w = measureText(text, size, bold);
    this.drawText(text, centerX - w / 2, y, size, bold, color, italic);
  };

  PdfDocBuilder.prototype.drawSectionTitle = function (title) {
    var h = 19;
    this.ensureSpace(h + 28);
    var bottomY = this.y - h;
    this.fillRect(MARGIN_L, bottomY, CONTENT_W, h, RGB.TEAL_SOFT);
    this.fillRect(MARGIN_L, bottomY, 3.5, h, RGB.TEAL);
    this.drawLine(MARGIN_L, bottomY, MARGIN_L + CONTENT_W, bottomY, RGB.TEAL, 0.8);
    this.drawText(title, MARGIN_L + 9, bottomY + 6, 9.5, true, RGB.TEAL_DARK);
    this.y = bottomY - 6;
  };

  PdfDocBuilder.prototype.drawSubTitle = function (title) {
    this.ensureSpace(24);
    this.y -= 3;
    this.drawText(title, MARGIN_L, this.y - 9, 8.5, true, RGB.TEAL);
    this.y -= 13;
  };

  /**
   * Desenha uma grade chave-valor de 4 colunas (Rótulo | Valor | Rótulo | Valor)
   * ou linha mesclada (Rótulo | Valor longo em 3 colunas).
   */
  PdfDocBuilder.prototype.drawKvTable = function (rows) {
    var wL1 = 92;
    var wV1 = 171.64;
    var wL2 = 92;
    var wV2 = 171.64;
    var fontSize = 8;
    var lineH = 10.5;
    var padX = 5;
    var padY = 4;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var rowH;
      if (r.full) {
        var lLines = wrapText(r.label, wL1 - padX * 2, fontSize, true);
        var vLines = wrapText(r.value, (wV1 + wL2 + wV2) - padX * 2, fontSize, false);
        var maxLines = Math.max(lLines.length, vLines.length);
        rowH = Math.max(17, maxLines * lineH + padY * 2);
        this.ensureSpace(rowH);

        var yBot = this.y - rowH;
        this.fillRect(MARGIN_L, yBot, wL1, rowH, RGB.LABEL_BG);
        this.fillRect(MARGIN_L + wL1, yBot, wV1 + wL2 + wV2, rowH, RGB.WHITE);
        this.strokeRect(MARGIN_L, yBot, wL1, rowH, RGB.BORDER, 0.45);
        this.strokeRect(MARGIN_L + wL1, yBot, wV1 + wL2 + wV2, rowH, RGB.BORDER, 0.45);

        for (var li = 0; li < lLines.length; li++) {
          this.drawText(lLines[li], MARGIN_L + padX, this.y - padY - 7.5 - li * lineH, fontSize, true, RGB.MUTED);
        }
        for (var vi = 0; vi < vLines.length; vi++) {
          this.drawText(vLines[vi], MARGIN_L + wL1 + padX, this.y - padY - 7.5 - vi * lineH, fontSize, false, RGB.TEXT);
        }
        this.y = yBot;
      } else {
        var l1 = wrapText(r.l1, wL1 - padX * 2, fontSize, true);
        var v1 = wrapText(r.v1, wV1 - padX * 2, fontSize, !!r.boldV1);
        var l2 = wrapText(r.l2, wL2 - padX * 2, fontSize, true);
        var v2 = wrapText(r.v2, wV2 - padX * 2, fontSize, false);
        var maxL = Math.max(l1.length, v1.length, l2.length, v2.length);
        rowH = Math.max(17, maxL * lineH + padY * 2);
        this.ensureSpace(rowH);

        var yb = this.y - rowH;
        var xs = [MARGIN_L, MARGIN_L + wL1, MARGIN_L + wL1 + wV1, MARGIN_L + wL1 + wV1 + wL2];
        var ws = [wL1, wV1, wL2, wV2];
        var bgs = [RGB.LABEL_BG, RGB.WHITE, RGB.LABEL_BG, RGB.WHITE];
        var colsLines = [l1, v1, l2, v2];
        var bolds = [true, !!r.boldV1, true, false];
        var colors = [RGB.MUTED, RGB.TEXT, RGB.MUTED, RGB.TEXT];

        for (var c = 0; c < 4; c++) {
          this.fillRect(xs[c], yb, ws[c], rowH, bgs[c]);
          this.strokeRect(xs[c], yb, ws[c], rowH, RGB.BORDER, 0.45);
          for (var k = 0; k < colsLines[c].length; k++) {
            this.drawText(colsLines[c][k], xs[c] + padX, this.y - padY - 7.5 - k * lineH, fontSize, bolds[c], colors[c]);
          }
        }
        this.y = yb;
      }
    }
    this.y -= 8;
  };

  /**
   * Desenha tabela estruturada com cabeçalho teal colorido, zebrado e repetição
   * automática de cabeçalho quando houver quebra de página!
   */
  PdfDocBuilder.prototype.drawDataTable = function (columns, rowsData, opts) {
    var o = opts || {};
    var fontSize = o.fontSize || 7.5;
    var hdrFontSize = o.hdrFontSize || 7.5;
    var lineH = o.lineH || 9.8;
    var padX = o.padX != null ? o.padX : 4;
    var padY = o.padY != null ? o.padY : 3.5;
    var hdrBg = o.headerBg || RGB.TEAL;
    var hdrH = 17;

    var self = this;

    function renderHeader() {
      var yb = self.y - hdrH;
      var cx = MARGIN_L;
      for (var c = 0; c < columns.length; c++) {
        var col = columns[c];
        self.fillRect(cx, yb, col.w, hdrH, hdrBg);
        self.strokeRect(cx, yb, col.w, hdrH, hdrBg, 0.4);
        if (col.align === 'center') {
          self.drawTextCenter(col.label, cx + col.w / 2, yb + 5.5, hdrFontSize, true, RGB.WHITE);
        } else {
          self.drawText(col.label, cx + padX, yb + 5.5, hdrFontSize, true, RGB.WHITE);
        }
        cx += col.w;
      }
      self.y = yb;
    }

    // Garante espaço para o cabeçalho + pelo menos 1 linha de dados
    this.ensureSpace(hdrH + 18);
    renderHeader();

    for (var rIdx = 0; rIdx < rowsData.length; rIdx++) {
      var row = rowsData[rIdx];
      var wrappedCols = [];
      var maxLines = 1;
      for (var c = 0; c < columns.length; c++) {
        var col = columns[c];
        var val = row[c] != null ? String(row[c]) : '-';
        var isBold = (c === 0 && o.boldFirstCol);
        var wLines = wrapText(val, col.w - padX * 2, fontSize, isBold);
        wrappedCols.push(wLines);
        if (wLines.length > maxLines) maxLines = wLines.length;
      }

      var rowH = Math.max(15, maxLines * lineH + padY * 2);
      this.ensureSpace(rowH, renderHeader);

      var yb = this.y - rowH;
      var bg = (rIdx % 2 === 1) ? RGB.ZEBRA_BG : RGB.WHITE;
      var cx = MARGIN_L;

      for (var c2 = 0; c2 < columns.length; c2++) {
        var col2 = columns[c2];
        var cellLines = wrappedCols[c2];
        var boldCell = (c2 === 0 && o.boldFirstCol);
        this.fillRect(cx, yb, col2.w, rowH, bg);
        this.strokeRect(cx, yb, col2.w, rowH, RGB.BORDER, 0.4);

        for (var l = 0; l < cellLines.length; l++) {
          var textY = this.y - padY - 6.8 - l * lineH;
          if (col2.align === 'center') {
            this.drawTextCenter(cellLines[l], cx + col2.w / 2, textY, fontSize, boldCell, RGB.TEXT);
          } else {
            this.drawText(cellLines[l], cx + padX, textY, fontSize, boldCell, RGB.TEXT);
          }
        }
        cx += col2.w;
      }
      this.y = yb;
    }

    this.y -= 8;
  };

  PdfDocBuilder.prototype.drawChart = function () {
    if (!this.jpegInfo) {
      this.ensureSpace(22);
      this.drawText('Gráfico não anexado ou formato incompatível com JPEG.', MARGIN_L, this.y - 10, 8, false, RGB.MUTED, true);
      this.y -= 18;
      return;
    }

    var drawW = CONTENT_W;
    var drawH = drawW * (this.jpegInfo.height / this.jpegInfo.width);
    var maxH = 260;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * (this.jpegInfo.width / this.jpegInfo.height);
    }

    this.ensureSpace(drawH + 24);

    var imgX = MARGIN_L + (CONTENT_W - drawW) / 2;
    var imgY = this.y - drawH;

    // Borda suave ao redor do gráfico
    this.fillRect(imgX - 1, imgY - 1, drawW + 2, drawH + 2, RGB.WHITE);
    this.current.pushAscii(
      'q\n' +
      fNum(drawW) + ' 0 0 ' + fNum(drawH) + ' ' + fNum(imgX) + ' ' + fNum(imgY) + ' cm\n' +
      '/Im1 Do\nQ\n'
    );
    this.strokeRect(imgX, imgY, drawW, drawH, RGB.BORDER, 0.6);
    this.pages[this.pages.length - 1].hasImage = true;

    this.y = imgY - 11;
    this.drawTextCenter('Figura 1: Evolução temporal dos parâmetros vitais transoperatórios.', MARGIN_L + CONTENT_W / 2, this.y, 7.5, false, RGB.MUTED, true);
    this.y -= 12;
  };

  PdfDocBuilder.prototype.stampFooters = function () {
    var total = this.pages.length;
    for (var i = 0; i < total; i++) {
      var page = this.pages[i];
      var s = page.stream;
      var lineY = 30;
      s.pushAscii(
        'q\n' + rgbStroke(RGB.BORDER) + '0.5 w\n' +
        fNum(MARGIN_L) + ' ' + fNum(lineY) + ' m ' + fNum(MARGIN_L + CONTENT_W) + ' ' + fNum(lineY) + ' l S\nQ\n'
      );

      var leftLabel = this.data.header.brandName + '  •  Ficha Anestésica (' + this.data.header.date + ')';
      var rightLabel = 'AnestesioVolante - Página ' + (i + 1) + ' de ' + total;

      s.pushAscii('BT\n' + rgbFill(RGB.MUTED) + '/F1 7.5 Tf\n1 0 0 1 ' + fNum(MARGIN_L) + ' 19 Tm\n');
      s.pushBytes(toWinAnsiLiteralBytes(leftLabel));
      s.pushAscii(' Tj\nET\n');

      var rw = measureText(rightLabel, 7.5, false);
      s.pushAscii('BT\n' + rgbFill(RGB.MUTED) + '/F1 7.5 Tf\n1 0 0 1 ' + fNum(MARGIN_L + CONTENT_W - rw) + ' 19 Tm\n');
      s.pushBytes(toWinAnsiLiteralBytes(rightLabel));
      s.pushAscii(' Tj\nET\n');
    }
  };

  // =========================================================================
  // Montagem do Documento Clínico & Serialização Binária PDF 1.4
  // =========================================================================

  function renderContent(doc) {
    var d = doc.data;

    // 1. Identificação do Paciente & Procedimento
    doc.drawSectionTitle('1. IDENTIFICAÇÃO DO PACIENTE & PROCEDIMENTO');
    doc.drawKvTable([
      { l1: 'Paciente', v1: d.patient.name, boldV1: true, l2: 'Espécie / Raça', v2: d.patient.species + ' • ' + d.patient.breed },
      { l1: 'Peso Corporal', v1: d.patient.weight, boldV1: true, l2: 'Sexo / Idade', v2: d.patient.sex + ' • ' + d.patient.age },
      { l1: 'Tutor', v1: d.patient.owner, l2: 'Contato Tutor', v2: d.patient.ownerPhone },
      { l1: 'Procedimento', v1: d.patient.procedure, boldV1: true, l2: 'Cirurgião(ã)', v2: d.patient.surgeon },
      { l1: 'Clínica / Local', v1: d.header.clinic, l2: 'Horário', v2: d.header.startTime + ' às ' + d.header.endTime + (d.header.duration ? ' (' + d.header.duration + ')' : '') }
    ]);

    // 2. Avaliação Pré-Anestésica & Classificação ASA
    doc.drawSectionTitle('2. AVALIAÇÃO PRÉ-ANESTÉSICA & CLASSIFICAÇÃO ASA');
    var asaColors = getAsaRgb(d.preAnesthetic.asaLabel, d.preAnesthetic.isEmergency);
    doc.ensureSpace(26);
    var boxH = 22;
    var boxY = doc.y - boxH;
    doc.fillRect(MARGIN_L, boxY, CONTENT_W, boxH, RGB.ZEBRA_BG);
    doc.strokeRect(MARGIN_L, boxY, CONTENT_W, boxH, asaColors.border, 0.6);
    doc.drawText('Classificação de Risco:', MARGIN_L + 8, boxY + 7.5, 8.5, true, RGB.MUTED);

    var badgeX = MARGIN_L + 114;
    var asaTxt = d.preAnesthetic.asaLabel;
    var asaW = measureText(asaTxt, 9, true) + 16;
    doc.fillRect(badgeX, boxY + 4, asaW, 14, asaColors.bg);
    doc.strokeRect(badgeX, boxY + 4, asaW, 14, asaColors.border, 0.5);
    doc.drawTextCenter(asaTxt, badgeX + asaW / 2, boxY + 7.5, 9, true, asaColors.fg);

    if (d.preAnesthetic.isEmergency) {
      var emX = badgeX + asaW + 8;
      var emTxt = 'EMERGÊNCIA';
      var emW = measureText(emTxt, 8, true) + 14;
      doc.fillRect(emX, boxY + 4, emW, 14, RGB.RED);
      doc.drawTextCenter(emTxt, emX + emW / 2, boxY + 7.8, 8, true, RGB.WHITE);
    }
    doc.y = boxY - 6;

    var preRows = [
      { l1: 'Jejum', v1: d.preAnesthetic.fasting, l2: 'Hidratação', v2: d.preAnesthetic.hydration },
      { l1: 'Mucosas / TPC', v1: d.preAnesthetic.mucous + ' • TPC: ' + d.preAnesthetic.tpc, l2: 'Ausculta', v2: d.preAnesthetic.auscultation },
      { l1: 'Basais (FC / FR)', v1: d.preAnesthetic.baselineHR + ' | ' + d.preAnesthetic.baselineRR, l2: 'PA / Temp / Glic.', v2: d.preAnesthetic.baselineBP + ' | ' + d.preAnesthetic.baselineTemp + ' | ' + d.preAnesthetic.glucose },
      { l1: 'Via Aérea / TET', v1: d.preAnesthetic.airway, l2: 'Exames Pré-Op', v2: d.preAnesthetic.exams },
      { l1: 'Comorbidades', v1: d.preAnesthetic.comorbidities, l2: 'Alergias', v2: d.preAnesthetic.allergies }
    ];
    if (d.preAnesthetic.notes) {
      preRows.push({ full: true, label: 'Obs. Pré-Anest.', value: d.preAnesthetic.notes });
    }
    doc.drawKvTable(preRows);

    // 3. Protocolo Farmacológico
    doc.drawSectionTitle('3. PROTOCOLO FARMACOLÓGICO');
    var hasAnyDrug = false;
    for (var g = 0; g < d.drugs.length; g++) {
      if (d.drugs[g].items.length > 0) { hasAnyDrug = true; break; }
    }

    if (!hasAnyDrug) {
      doc.ensureSpace(16);
      doc.drawText('Nenhum fármaco registrado neste caso.', MARGIN_L, doc.y - 9, 8, false, RGB.MUTED, true);
      doc.y -= 18;
    } else {
      // Soma das larguras = 527.28 pt
      var drugCols = [
        { label: 'Fármaco', w: 112, align: 'left' },
        { label: 'Conc.', w: 62, align: 'left' },
        { label: 'Dose', w: 68, align: 'center' },
        { label: 'Via', w: 40, align: 'center' },
        { label: 'Vol. / Taxa', w: 76, align: 'center' },
        { label: 'Hora', w: 46, align: 'center' },
        { label: 'Observações', w: 123.28, align: 'left' }
      ];

      for (var pIdx = 0; pIdx < d.drugs.length; pIdx++) {
        var grp = d.drugs[pIdx];
        if (!grp.items.length) continue;
        doc.drawSubTitle(grp.title);
        var dRows = [];
        for (var i = 0; i < grp.items.length; i++) {
          var it = grp.items[i];
          dRows.push([it.name, it.concentration, it.dose, it.route, it.volumeRate, it.time, it.notes]);
        }
        doc.drawDataTable(drugCols, dRows, { boldFirstCol: true });
      }
    }

    // 4. Gráfico Multiparamétrico Transoperatório
    doc.drawSectionTitle('4. GRÁFICO MULTIPARAMÉTRICO TRANSOPERATÓRIO');
    doc.drawChart();

    // 5. Registro Cronológico de Parâmetros & Eventos
    doc.drawSectionTitle('5. REGISTRO CRONOLÓGICO DE PARÂMETROS & EVENTOS');
    if (!d.monitoring.length) {
      doc.ensureSpace(16);
      doc.drawText('Nenhum registro cronológico de monitoramento lançado.', MARGIN_L, doc.y - 9, 8, false, RGB.MUTED, true);
      doc.y -= 18;
    } else {
      // Soma = 527.28 pt
      var monCols = [
        { label: 'Hora', w: 38, align: 'center' },
        { label: 'Min', w: 28, align: 'center' },
        { label: 'FC', w: 32, align: 'center' },
        { label: 'FR', w: 32, align: 'center' },
        { label: 'PAS/PAM/PAD', w: 74, align: 'center' },
        { label: 'SpO2', w: 36, align: 'center' },
        { label: 'EtCO2', w: 38, align: 'center' },
        { label: 'Temp', w: 36, align: 'center' },
        { label: 'Vap%', w: 36, align: 'center' },
        { label: 'Plano', w: 58, align: 'center' },
        { label: 'Obs.', w: 119.28, align: 'left' }
      ];
      var monRows = [];
      for (var m = 0; m < d.monitoring.length; m++) {
        var mr = d.monitoring[m];
        monRows.push([mr.time, mr.min, mr.hr, mr.rr, mr.bp, mr.spo2, mr.etco2, mr.temp, mr.vap, mr.plane, mr.notes || '-']);
      }
      doc.drawDataTable(monCols, monRows, { boldFirstCol: true, fontSize: 7.2, hdrFontSize: 7.2, padX: 3 });
    }

    if (d.events.length) {
      doc.drawSubTitle('Eventos Cirúrgicos & Intercorrências');
      var evCols = [
        { label: 'Hora', w: 48, align: 'center' },
        { label: 'Min', w: 40, align: 'center' },
        { label: 'Tipo / Categoria', w: 120, align: 'left' },
        { label: 'Descrição', w: 319.28, align: 'left' }
      ];
      var evRows = [];
      for (var e = 0; e < d.events.length; e++) {
        var ev = d.events[e];
        evRows.push([ev.time, ev.min, ev.type, ev.description]);
      }
      doc.drawDataTable(evCols, evRows, { headerBg: RGB.TEAL_DARK });
    }

    // 6. Pós-Operatório / Observações & Assinatura
    doc.drawSectionTitle('6. PÓS-OPERATÓRIO / OBSERVAÇÕES & ASSINATURA');
    doc.drawKvTable([
      { l1: 'Recuperação', v1: d.postOp.recovery, l2: 'Escore de Dor', v2: d.postOp.painScore },
      { full: true, label: 'Analgesia Pós-Op', value: d.postOp.analgesia },
      { full: true, label: 'Recomendações', value: d.postOp.discharge },
      { full: true, label: 'Observações', value: d.postOp.notes }
    ]);

    // Bloco de Assinatura
    doc.ensureSpace(64);
    doc.y -= 18;
    var cx = MARGIN_L + CONTENT_W / 2;
    doc.drawLine(cx - 120, doc.y, cx + 120, doc.y, RGB.MUTED, 0.7);
    doc.y -= 12;
    doc.drawTextCenter(d.header.anesthetist, cx, doc.y, 9.5, true, RGB.TEXT);
    doc.y -= 11;
    doc.drawTextCenter('Médico Veterinário Anestesista' + (d.header.crmv ? (' • CRMV: ' + d.header.crmv) : ''), cx, doc.y, 8, false, RGB.MUTED);
    doc.y -= 10;
    doc.drawTextCenter(d.header.clinic + ' - ' + d.header.date, cx, doc.y, 7.5, false, RGB.MUTED, true);

    doc.stampFooters();
  }

  function buildPdfBytes(doc) {
    var hasImage = false;
    for (var i = 0; i < doc.pages.length; i++) {
      if (doc.pages[i].hasImage) { hasImage = true; break; }
    }

    // IDs dos Objetos PDF:
    // 1: Catalog
    // 2: Pages
    // 3: Font F1 (Helvetica)
    // 4: Font F2 (Helvetica-Bold)
    // 5: Font F3 (Helvetica-Oblique)
    // (6 opcional): Image XObject /Im1
    // Seguido por pares (PageObj, ContentStreamObj) para cada página.
    var nextObjId = 6;
    var imageObjId = 0;
    if (hasImage && doc.jpegInfo) {
      imageObjId = nextObjId++;
    }

    var pageIds = [];
    var contentIds = [];
    for (var p = 0; p < doc.pages.length; p++) {
      pageIds.push(nextObjId++);
      contentIds.push(nextObjId++);
    }

    var objects = []; // cada item: { id: number, chunks: Uint8Array[] }

    function makeTextObj(id, bodyStr) {
      return {
        id: id,
        chunks: [asciiToBytes(id + ' 0 obj\n' + bodyStr + '\nendobj\n')]
      };
    }

    function makeStreamObj(id, dictStr, streamBytes) {
      var header = asciiToBytes(
        id + ' 0 obj\n<< ' + dictStr + ' /Length ' + streamBytes.length + ' >>\nstream\n'
      );
      var footer = asciiToBytes('\nendstream\nendobj\n');
      return {
        id: id,
        chunks: [header, streamBytes, footer]
      };
    }

    objects.push(makeTextObj(1, '<< /Type /Catalog /Pages 2 0 R >>'));

    var kidsRefs = [];
    for (var k = 0; k < pageIds.length; k++) {
      kidsRefs.push(pageIds[k] + ' 0 R');
    }
    objects.push(makeTextObj(2, '<< /Type /Pages /Kids [ ' + kidsRefs.join(' ') + ' ] /Count ' + pageIds.length + ' >>'));

    objects.push(makeTextObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
    objects.push(makeTextObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
    objects.push(makeTextObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'));

    if (imageObjId > 0) {
      var imgDict = '/Type /XObject /Subtype /Image' +
        ' /Width ' + doc.jpegInfo.width +
        ' /Height ' + doc.jpegInfo.height +
        ' /ColorSpace ' + doc.jpegInfo.colorSpace +
        ' /BitsPerComponent 8' +
        ' /Filter /DCTDecode';
      objects.push(makeStreamObj(imageObjId, imgDict, doc.jpegInfo.bytes));
    }

    for (var p2 = 0; p2 < doc.pages.length; p2++) {
      var pId = pageIds[p2];
      var cId = contentIds[p2];
      var xObjRes = (doc.pages[p2].hasImage && imageObjId > 0)
        ? (' /XObject << /Im1 ' + imageObjId + ' 0 R >>')
        : '';

      var pageDict = '<< /Type /Page /Parent 2 0 R' +
        ' /MediaBox [0 0 ' + fNum(PAGE_W) + ' ' + fNum(PAGE_H) + ']' +
        ' /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>' + xObjRes + ' >>' +
        ' /Contents ' + cId + ' 0 R >>';

      objects.push(makeTextObj(pId, pageDict));
      objects.push(makeStreamObj(cId, '', doc.pages[p2].stream.toUint8Array()));
    }

    // Ordena por ID crescente para tabela xref contígua 0..N
    objects.sort(function (a, b) { return a.id - b.id; });

    // Cabeçalho binário PDF 1.4
    var pdfHeader = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, // %PDF-1.4\n
      0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A                    // %\xE2\xE3\xCF\xD3\n
    ]);

    var builder = new ByteChunkBuilder();
    builder.pushBytes(pdfHeader);

    var offsets = new Array(objects.length + 1);
    offsets[0] = 0;

    for (var oIdx = 0; oIdx < objects.length; oIdx++) {
      var obj = objects[oIdx];
      offsets[obj.id] = builder._length;
      for (var cIdx = 0; cIdx < obj.chunks.length; cIdx++) {
        builder.pushBytes(obj.chunks[cIdx]);
      }
    }

    var xrefOffset = builder._length;
    var totalObjs = objects.length + 1;

    var xrefLines = ['xref\n', '0 ' + totalObjs + '\n', '0000000000 65535 f \n'];
    for (var id = 1; id < totalObjs; id++) {
      var offStr = String(offsets[id]);
      while (offStr.length < 10) offStr = '0' + offStr;
      xrefLines.push(offStr + ' 00000 n \n');
    }

    var trailerStr = xrefLines.join('') +
      'trailer\n<< /Size ' + totalObjs + ' /Root 1 0 R >>\n' +
      'startxref\n' + xrefOffset + '\n%%EOF\n';

    builder.pushAscii(trailerStr);
    return builder.toUint8Array();
  }

  // =========================================================================
  // API Pública
  // =========================================================================

  var PDF_MIME = 'application/pdf';

  function generateBytes(caseData, settings, chartJpegDataUrl) {
    var data = normalizeData(caseData, settings);
    var jpegInfo = decodeJpegDataUrl(chartJpegDataUrl);
    var doc = new PdfDocBuilder(data, jpegInfo);
    renderContent(doc);
    return buildPdfBytes(doc);
  }

  function generate(caseData, settings, chartJpegDataUrl) {
    var bytes = generateBytes(caseData, settings, chartJpegDataUrl);
    return new Blob([bytes], { type: PDF_MIME });
  }

  function triggerDownload(blob, filename) {
    if (AV.downloadBlob) {
      AV.downloadBlob(blob, filename);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function download(caseData, settings, chartJpegDataUrl, customFilename) {
    var data = normalizeData(caseData, settings);
    var fname = customFilename || ('Ficha_' + sanitizeFilename(data.patient.name) + '_' + data.header.date.replace(/\//g, '-') + '.pdf');
    var blob = generate(caseData, settings, chartJpegDataUrl);
    if (typeof document !== 'undefined') {
      triggerDownload(blob, fname);
    }
    return blob;
  }

  AV.ExportPDF = {
    generate: generate,
    generateBytes: generateBytes,
    download: download,
    MIME_TYPE: PDF_MIME
  };
})(typeof window !== 'undefined' ? window : globalThis);
