/**
 * AnestesioVolante - ExportDOCX (100% Offline Pure JS OpenXML)
 * Gera arquivos .docx (Word 2007+ / LibreOffice / Google Docs) sem dependências externas.
 * Depende apenas de window.AV.ZipBuilder.
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  // =========================================================================
  // Helpers de Texto, XML & Formatação
  // =========================================================================

  function str(val, fallback) {
    if (val === null || val === undefined) return fallback !== undefined ? fallback : '';
    var s = String(val).trim();
    return s.length ? s : (fallback !== undefined ? fallback : '');
  }

  function numStr(val, decimals, suffix) {
    if (val === null || val === undefined || val === '') return '—';
    var n = Number(val);
    if (isNaN(n)) return str(val, '—');
    var formatted = typeof decimals === 'number' ? n.toFixed(decimals).replace(/\.0+$/, '') : String(n);
    return suffix ? (formatted + ' ' + suffix) : formatted;
  }

  function sanitizeXmlChars(input) {
    // Remove caracteres de controle inválidos em XML 1.0 (exceto TAB \x09, LF \x0A, CR \x0D)
    return String(input == null ? '' : input).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }

  function xmlEscape(input) {
    return sanitizeXmlChars(input)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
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

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function sanitizeFilename(name) {
    return String(name || 'ficha-anestesica')
      .normalize ? String(name || 'ficha-anestesica')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'ficha-anestesica'
      : 'ficha-anestesica';
  }

  // =========================================================================
  // Decodificação Base64 & Leitura de Dimensões de Imagem (PNG / JPEG)
  // =========================================================================

  function decodeDataUrl(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    var trimmed = dataUrl.trim();
    if (!trimmed) return null;

    var mime = 'image/png';
    var b64 = trimmed;
    var match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
    if (match) {
      mime = match[1].toLowerCase();
      b64 = match[2];
    } else if (trimmed.indexOf('data:') === 0) {
      return null;
    }

    try {
      var binary = global.atob(b64.replace(/\s+/g, ''));
      var len = binary.length;
      if (len < 24) return null;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      var dims = readImageDimensions(bytes, mime);
      if (!dims || !dims.width || !dims.height) return null;

      return {
        bytes: bytes,
        ext: dims.ext,
        contentType: dims.contentType,
        width: dims.width,
        height: dims.height
      };
    } catch (e) {
      return null;
    }
  }

  function readImageDimensions(bytes, mimeHint) {
    // Assinatura PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes.length >= 24 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47
    ) {
      var w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
      var h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
      if (w > 0 && h > 0) {
        return { width: w, height: h, ext: 'png', contentType: 'image/png' };
      }
    }

    // Assinatura JPEG: FF D8
    if (bytes.length >= 4 && bytes[0] === 0xFF && bytes[1] === 0xD8) {
      var pos = 2;
      while (pos + 4 < bytes.length) {
        if (bytes[pos] !== 0xFF) {
          pos++;
          continue;
        }
        while (pos < bytes.length && bytes[pos] === 0xFF) pos++;
        if (pos >= bytes.length) break;
        var marker = bytes[pos++];
        if (marker === 0xD8 || marker === 0xD9 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
          continue;
        }
        if (pos + 2 > bytes.length) break;
        var segLen = (bytes[pos] << 8) | bytes[pos + 1];
        if (segLen < 2 || pos + segLen > bytes.length) break;

        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        var isSOF = (
          (marker >= 0xC0 && marker <= 0xC3) ||
          (marker >= 0xC5 && marker <= 0xC7) ||
          (marker >= 0xC9 && marker <= 0xCB) ||
          (marker >= 0xCD && marker <= 0xCF)
        );
        if (isSOF && segLen >= 7) {
          var jh = (bytes[pos + 3] << 8) | bytes[pos + 4];
          var jw = (bytes[pos + 5] << 8) | bytes[pos + 6];
          if (jw > 0 && jh > 0) {
            return { width: jw, height: jh, ext: 'jpeg', contentType: 'image/jpeg' };
          }
        }
        pos += segLen;
      }
    }

    if (mimeHint === 'image/jpeg' || mimeHint === 'image/jpg') {
      return { width: 1200, height: 600, ext: 'jpeg', contentType: 'image/jpeg' };
    }
    return null;
  }

  // =========================================================================
  // Normalização de Dados do Caso e Configurações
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
    var autoStart = monArr.length ? (monArr[0].time || '—') : '—';
    var autoEnd = monArr.length ? (monArr[monArr.length - 1].time || '—') : '—';
    var startTime = str(c.startTime || c.horaInicio || c.inicio, autoStart);
    var endTime = str(c.endTime || c.horaFim || c.fim, autoEnd);
    var duration = str(c.duration || c.duracao, monArr.length && monArr[monArr.length - 1].elapsedMin != null ? (monArr[monArr.length - 1].elapsedMin + ' min') : '');
    var status = str(c.status, 'Finalizado');

    var asaRaw = str(pre.asa || pre.asaClass || pre.classificacaoAsa || c.asa, 'Não informado');
    var asaClean = asaRaw.toUpperCase().indexOf('ASA') === 0 ? asaRaw.toUpperCase() : ('ASA ' + asaRaw.toUpperCase());
    if (asaRaw === 'Não informado') asaClean = 'ASA N/I';
    var isEmergency = !!(pre.emergency || pre.emergencia || pre.isEmergency || pre.asaEmergency || c.emergency || /\bE\b/.test(asaClean));
    if (isEmergency && !/E$/.test(asaClean) && asaClean !== 'ASA N/I') {
      asaClean += 'E';
    }

    var fastingStr = str(pre.fasting || pre.jejum, '');
    if (!fastingStr && pre.fastingHours) {
      fastingStr = str(pre.fastingHours) + 'h';
    }
    if (!fastingStr && (pre.fastingFood || pre.fastingWater || pre.jejumSolido || pre.jejumHidrico)) {
      fastingStr = 'Sólidos: ' + str(pre.fastingFood || pre.jejumSolido, '—') +
        ' | Hídrico: ' + str(pre.fastingWater || pre.jejumHidrico, '—');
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

    var drugsList = normalizeDrugs(c);
    var monitoringRows = normalizeMonitoring(c);
    var eventsList = normalizeEvents(c);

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
        status: status,
        caseCode: str(c.code || c.codigo || c.id, '')
      },
      patient: {
        name: str(p.name || p.nome, 'Não informado'),
        species: str(p.species || p.especie, '—'),
        breed: str(p.breed || p.raca, '—'),
        sex: str(p.sex || p.sexo, '—') + (p.neutered || p.castrado ? ' (Castrado)' : ''),
        age: str(p.age || p.idade, '—'),
        weight: numStr(p.weight != null ? p.weight : (p.peso != null ? p.peso : p.weightKg), 2, 'kg'),
        owner: str(p.ownerName || p.tutor || p.proprietario || c.tutor, '—'),
        ownerPhone: str(p.ownerPhone || p.telefoneTutor || c.telefoneTutor, '—'),
        procedure: str(c.procedure || c.procedimento || p.procedure || p.procedimento, 'Não informado'),
        surgeon: str(c.surgeon || c.cirurgiao || p.surgeon || p.veterinarian, '—')
      },
      preAnesthetic: {
        asaLabel: asaClean,
        asaRaw: asaRaw,
        isEmergency: isEmergency,
        fasting: fastingStr || '—',
        hydration: str(pre.hydration || pre.hidratacao, '—'),
        mucous: str(pre.mucousMembranes || pre.mucosas || bv.mucosa, '—'),
        tpc: str(pre.tpc || pre.crt || bv.tpc, '—'),
        auscultation: str(pre.auscultation || pre.ausculta, '—'),
        baselineHR: numStr(pre.baselineHR || pre.fcBasal || bv.hr, 0, 'bpm'),
        baselineRR: numStr(pre.baselineRR || pre.frBasal || bv.rr, 0, 'mpm'),
        baselineBP: bpBasal || '—',
        baselineTemp: numStr(pre.baselineTemp || pre.tempBasal || bv.temp, 1, '°C'),
        glucose: str(pre.glucose || pre.glicemia || p.glucose, '—'),
        airway: airInfo.length ? airInfo.join(' | ') : '—',
        comorbidities: comorbStr,
        allergies: str(pre.allergies || pre.alergias, 'Nenhuma conhecida'),
        exams: str(pre.exams || pre.exames, '—'),
        notes: str(pre.riskNotes || pre.observacoesPre || pre.preAnestheticNotes || pre.notes, '')
      },
      drugs: drugsList,
      monitoring: monitoringRows,
      events: eventsList,
      postOp: {
        recovery: str(typeof post === 'string' ? post : (post.recovery || post.recuperacao || c.recoveryQuality), '—'),
        painScore: str(post.painScore || post.escoreDor || c.painScore, '—'),
        analgesia: str(post.analgesia || post.analgesiaPos || c.postOpAnalgesia, '—'),
        discharge: str(post.dischargeNotes || post.recomendacoes || c.dischargeNotes, '—'),
        notes: str(post.notes || post.observacoes || c.notes || c.observations || c.observacoes, 'Sem intercorrências adicionais registradas.')
      }
    };
  }

  function mapPhaseKey(rawPhase) {
    var p = str(rawPhase, '').toLowerCase();
    if (/mpa|pre|pré/.test(p)) return 'MPA';
    if (/indu/.test(p)) return 'INDUCAO';
    if (/cri|infus|cont[ií]n/.test(p)) return 'CRI';
    if (/manut|inal|tiva|bloq|fluido|revers|p[oó]s/.test(p)) return 'MANUTENCAO';
    return 'MANUTENCAO';
  }

  function normalizeDrugs(c) {
    var groups = {
      MPA: [],
      INDUCAO: [],
      CRI: [],
      MANUTENCAO: []
    };

    var raw = c.drugs || c.medications || c.farmacos || c.protocol || c.protocolo;
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var d = raw[i];
        if (!d) continue;
        var key = mapPhaseKey(d.phase || d.fase || d.category || d.categoria || d.group);
        groups[key].push(formatDrugItem(d));
      }
    } else if (raw && typeof raw === 'object') {
      var objKeys = Object.keys(raw);
      for (var k = 0; k < objKeys.length; k++) {
        var prop = objKeys[k];
        var arr = raw[prop];
        if (Array.isArray(arr)) {
          var gKey = mapPhaseKey(prop);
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

  function formatDrugItem(d) {
    var doseVal = d.dose != null && d.dose !== '' ? String(d.dose) : '—';
    var doseUnit = str(d.doseUnit || d.unidadeDose || d.unit, '');
    if (doseVal !== '—' && doseUnit && doseVal.indexOf(doseUnit) === -1) {
      doseVal += ' ' + doseUnit;
    }

    var volParts = [];
    var vol = d.volume != null ? d.volume : (d.volumeMl != null ? d.volumeMl : d.ml);
    var rate = d.targetFlowMlH != null && d.bagVolumeMl ? d.targetFlowMlH : (d.rate != null ? d.rate : (d.taxa != null ? d.taxa : d.rateMlH));
    if (vol !== undefined && vol !== null && vol !== '' && Number(vol) > 0) {
      volParts.push(numStr(vol, 2, 'mL'));
    }
    if (d.addDrugMl != null && Number(d.addDrugMl) > 0 && d.bagVolumeMl) {
      volParts.push('Aspirar ' + numStr(d.addDrugMl, 2, 'mL') + ' (Ser. ' + d.bagVolumeMl + ' mL)');
    }
    if (rate !== undefined && rate !== null && rate !== '' && Number(rate) > 0) {
      volParts.push(numStr(rate, 2, 'mL/h'));
    }

    var concStr = str(d.concentration || d.concentracao || d.conc, '');
    if (!concStr && d.concentrationMgMl != null && Number(d.concentrationMgMl) > 0) {
      concStr = numStr(d.concentrationMgMl, 2, 'mg/mL');
    }

    return {
      name: str(d.name || d.drug || d.farmaco || d.medication, '—'),
      concentration: concStr || '—',
      dose: doseVal,
      route: str(d.route || d.via, '—'),
      volumeRate: volParts.length ? volParts.join(' / ') : '—',
      time: str(d.time || d.horario || d.hora, '—'),
      notes: str(d.notes || d.obs || d.observacoes, '—')
    };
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
      var paStr = '—';
      if (pas != null || pam != null || pad != null) {
        paStr = (pas != null ? pas : '-') + '/' + (pam != null ? pam : '-') + '/' + (pad != null ? pad : '-');
      } else if (r.bp || r.pa) {
        paStr = str(r.bp || r.pa, '—');
      }

      out.push({
        time: str(r.time || r.hora || r.horario, '—'),
        min: r.elapsed != null ? String(r.elapsed) : (r.elapsedMin != null ? String(r.elapsedMin) : (r.min != null ? String(r.min) : (r.minutes != null ? String(r.minutes) : '—'))),
        hr: r.hr != null ? String(r.hr) : (r.fc != null ? String(r.fc) : '—'),
        rr: r.rr != null ? String(r.rr) : (r.fr != null ? String(r.fr) : '—'),
        bp: paStr,
        spo2: r.spo2 != null ? String(r.spo2) : (r.spO2 != null ? String(r.spO2) : '—'),
        etco2: r.etco2 != null ? String(r.etco2) : (r.etCO2 != null ? String(r.etCO2) : '—'),
        temp: r.temp != null ? numStr(r.temp, 1, '') : (r.temperature != null ? numStr(r.temperature, 1, '') : '—'),
        vap: r.vap != null ? String(r.vap) : (r.vaporizerPct != null ? String(r.vaporizerPct) : (r.vaporizer != null ? String(r.vaporizer) : (r.agentPct != null ? String(r.agentPct) : '—'))),
        plane: str(r.plane || r.plano, '—'),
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
        time: str(ev.time || ev.hora || ev.horario, '—'),
        min: ev.elapsed != null ? String(ev.elapsed) : (ev.elapsedMin != null ? String(ev.elapsedMin) : (ev.min != null ? String(ev.min) : '—')),
        type: str(ev.type || ev.tipo || ev.category, 'Evento'),
        description: str(ev.description || ev.descricao || ev.label || ev.title || ev.obs, '—')
      });
    }
    return out;
  }

  // =========================================================================
  // Construtores XML OpenXML (WordprocessingML)
  // =========================================================================

  var PALETTE = {
    TEAL: '0F766E',
    TEAL_DARK: '115E59',
    TEAL_SOFT: 'F0FDFA',
    LABEL_BG: 'EEF2F6',
    ZEBRA_BG: 'F8FAFC',
    BORDER: 'CBD5E1',
    BORDER_LIGHT: 'E2E8F0',
    TEXT: '0F172A',
    MUTED: '475569',
    WHITE: 'FFFFFF'
  };

  function getAsaColors(asaLabel, isEmergency) {
    if (isEmergency) {
      return { bg: 'FEE2E2', fg: 'B91C1C', border: 'FCA5A5' };
    }
    if (/V\b/.test(asaLabel)) return { bg: 'FECACA', fg: '7F1D1D', border: 'F87171' };
    if (/IV\b/.test(asaLabel)) return { bg: 'FEE2E2', fg: 'B91C1C', border: 'FCA5A5' };
    if (/III\b/.test(asaLabel)) return { bg: 'FEF3C7', fg: 'B45309', border: 'FCD34D' };
    if (/II\b/.test(asaLabel)) return { bg: 'E0F2FE', fg: '0369A1', border: '7DD3FC' };
    if (/I\b/.test(asaLabel)) return { bg: 'DCFCE7', fg: '15803D', border: '86EFAC' };
    return { bg: 'F1F5F9', fg: '334155', border: 'CBD5E1' };
  }

  function wRun(text, opts) {
    var o = opts || {};
    var rPr = '<w:rPr>';
    rPr += '<w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/>';
    if (o.bold) rPr += '<w:b/>';
    if (o.italic) rPr += '<w:i/>';
    rPr += '<w:color w:val="' + (o.color || PALETTE.TEXT) + '"/>';
    var sz = o.sz || 18; // half-points (18 = 9pt)
    rPr += '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>';
    if (o.highlightBg) {
      rPr += '<w:shd w:val="clear" w:color="auto" w:fill="' + o.highlightBg + '"/>';
    }
    rPr += '</w:rPr>';

    var clean = sanitizeXmlChars(text == null ? '' : String(text));
    var lines = clean.split(/\r?\n/);
    var body = '';
    for (var i = 0; i < lines.length; i++) {
      if (i > 0) body += '<w:br/>';
      var seg = lines[i];
      body += '<w:t xml:space="preserve">' + xmlEscape(seg) + '</w:t>';
    }
    return '<w:r>' + rPr + body + '</w:r>';
  }

  function wPara(runsXml, opts) {
    var o = opts || {};
    var pPr = '<w:pPr>';
    if (o.style) pPr += '<w:pStyle w:val="' + o.style + '"/>';
    if (o.keepNext) pPr += '<w:keepNext/>';
    if (o.pBdrBottom) {
      pPr += '<w:pBdr><w:bottom w:val="single" w:sz="' + (o.pBdrSz || 8) + '" w:space="4" w:color="' + o.pBdrBottom + '"/></w:pBdr>';
    }
    if (o.fill) {
      pPr += '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>';
    }
    var before = o.before != null ? o.before : 0;
    var after = o.after != null ? o.after : 40;
    var line = o.line != null ? o.line : 240;
    pPr += '<w:spacing w:before="' + before + '" w:after="' + after + '" w:line="' + line + '" w:lineRule="auto"/>';
    if (o.jc) pPr += '<w:jc w:val="' + o.jc + '"/>';
    pPr += '</w:pPr>';

    return '<w:p>' + pPr + (runsXml || '') + '</w:p>';
  }

  function wCell(contentXml, opts) {
    var o = opts || {};
    var tcPr = '<w:tcPr>';
    if (o.w != null) {
      tcPr += '<w:tcW w:w="' + o.w + '" w:type="dxa"/>';
    }
    if (o.gridSpan && o.gridSpan > 1) {
      tcPr += '<w:gridSpan w:val="' + o.gridSpan + '"/>';
    }
    if (o.borders) {
      tcPr += o.borders;
    }
    if (o.fill) {
      tcPr += '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>';
    }
    if (o.mar) {
      tcPr += '<w:tcMar>' +
        '<w:top w:w="' + o.mar.t + '" w:type="dxa"/>' +
        '<w:left w:w="' + o.mar.l + '" w:type="dxa"/>' +
        '<w:bottom w:w="' + o.mar.b + '" w:type="dxa"/>' +
        '<w:right w:w="' + o.mar.r + '" w:type="dxa"/>' +
        '</w:tcMar>';
    }
    tcPr += '<w:vAlign w:val="' + (o.vAlign || 'center') + '"/>';
    tcPr += '</w:tcPr>';

    var body = contentXml && contentXml.length ? contentXml : wPara('');
    return '<w:tc>' + tcPr + body + '</w:tc>';
  }

  function wTableBorders(color, sz) {
    var c = color || PALETTE.BORDER;
    var s = sz || 4; // 4 eighths of a point = 0.5pt
    return '<w:tblBorders>' +
      '<w:top w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '<w:left w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '<w:bottom w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '<w:right w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '<w:insideH w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '<w:insideV w:val="single" w:sz="' + s + '" w:space="0" w:color="' + c + '"/>' +
      '</w:tblBorders>';
  }

  function wTableNoneBorders() {
    return '<w:tblBorders>' +
      '<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '</w:tblBorders>';
  }

  function wTable(colWidths, rowsXml, opts) {
    var o = opts || {};
    var totalW = 0;
    var gridXml = '<w:tblGrid>';
    for (var i = 0; i < colWidths.length; i++) {
      totalW += colWidths[i];
      gridXml += '<w:gridCol w:w="' + colWidths[i] + '"/>';
    }
    gridXml += '</w:tblGrid>';

    var padT = o.padT != null ? o.padT : 70;
    var padB = o.padB != null ? o.padB : 70;
    var padL = o.padL != null ? o.padL : 100;
    var padR = o.padR != null ? o.padR : 100;

    var tblPr = '<w:tblPr>' +
      '<w:tblW w:w="' + totalW + '" w:type="dxa"/>' +
      '<w:jc w:val="center"/>' +
      (o.noBorders ? wTableNoneBorders() : wTableBorders(o.borderColor || PALETTE.BORDER, o.borderSz || 4)) +
      '<w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar>' +
        '<w:top w:w="' + padT + '" w:type="dxa"/>' +
        '<w:left w:w="' + padL + '" w:type="dxa"/>' +
        '<w:bottom w:w="' + padB + '" w:type="dxa"/>' +
        '<w:right w:w="' + padR + '" w:type="dxa"/>' +
      '</w:tblCellMar>' +
      '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>' +
      '</w:tblPr>';

    return '<w:tbl>' + tblPr + gridXml + rowsXml + '</w:tbl>';
  }

  function wRow(cellsXml, opts) {
    var o = opts || {};
    var trPr = '<w:trPr>';
    trPr += '<w:cantSplit/>';
    if (o.isHeader) trPr += '<w:tblHeader/>';
    trPr += '</w:trPr>';
    return '<w:tr>' + trPr + cellsXml + '</w:tr>';
  }

  function sectionHeading(title) {
    return wPara(
      wRun('  ' + title, { bold: true, color: PALETTE.TEAL_DARK, sz: 21 }),
      {
        keepNext: true,
        before: 180,
        after: 80,
        fill: PALETTE.TEAL_SOFT,
        pBdrBottom: PALETTE.TEAL,
        pBdrSz: 12
      }
    );
  }

  function subHeading(title) {
    return wPara(
      wRun(title, { bold: true, color: PALETTE.TEAL, sz: 18 }),
      { keepNext: true, before: 120, after: 40 }
    );
  }

  // =========================================================================
  // Construção do word/document.xml
  // =========================================================================

  function buildDocumentXml(data, chartInfo) {
    // Largura útil A4 (11906 twips) com margens 1134 twips (2.0 cm) de cada lado = 9638 twips (~17.0 cm)
    var CONTENT_W = 9638;
    var parts = [];

    // -----------------------------------------------------------------------
    // Cabeçalho Estilizado (Banner Teal)
    // -----------------------------------------------------------------------
    var crmvPart = data.header.crmv ? (' • CRMV: ' + data.header.crmv) : '';
    var durPart = data.header.duration ? (' (' + data.header.duration + ')') : '';
    var bannerLeft =
      wPara(wRun(data.header.brandName, { bold: true, color: PALETTE.WHITE, sz: 28 }), { after: 20 }) +
      wPara(wRun('FICHA ANESTÉSICA VETERINÁRIA', { bold: true, color: 'CCFBF1', sz: 16 }), { after: 40 }) +
      wPara(wRun('Anestesista: ' + data.header.anesthetist + crmvPart, { color: PALETTE.WHITE, sz: 17 }), { after: 0 });

    var bannerRight =
      wPara(wRun('Clínica/Hospital: ' + data.header.clinic, { bold: true, color: PALETTE.WHITE, sz: 17 }), { jc: 'right', after: 20 }) +
      wPara(wRun('Data: ' + data.header.date + ' • ' + data.header.startTime + ' – ' + data.header.endTime + durPart, { color: 'CCFBF1', sz: 16 }), { jc: 'right', after: 20 }) +
      wPara(
        wRun(' STATUS: ' + data.header.status.toUpperCase() + ' ', {
          bold: true,
          color: PALETTE.TEAL_DARK,
          sz: 15,
          highlightBg: 'CCFBF1'
        }),
        { jc: 'right', after: 0 }
      );

    parts.push(wTable(
      [5538, 4100],
      wRow(
        wCell(bannerLeft, { w: 5538, fill: PALETTE.TEAL }) +
        wCell(bannerRight, { w: 4100, fill: PALETTE.TEAL })
      ),
      { noBorders: true, padT: 120, padB: 120, padL: 160, padR: 160 }
    ));

    // -----------------------------------------------------------------------
    // 1. Identificação do Paciente & Procedimento
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('1. IDENTIFICAÇÃO DO PACIENTE & PROCEDIMENTO'));

    var idCols = [1650, 3169, 1650, 3169]; // soma = 9638
    function kvRow(l1, v1, l2, v2) {
      return wRow(
        wCell(wPara(wRun(l1, { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[0], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(v1, { bold: true, color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[1], fill: PALETTE.WHITE }) +
        wCell(wPara(wRun(l2, { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[2], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(v2, { color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[3], fill: PALETTE.WHITE })
      );
    }

    var idRows =
      kvRow('Paciente', data.patient.name, 'Espécie / Raça', data.patient.species + ' • ' + data.patient.breed) +
      kvRow('Peso Corporal', data.patient.weight, 'Sexo / Idade', data.patient.sex + ' • ' + data.patient.age) +
      kvRow('Tutor', data.patient.owner, 'Contato Tutor', data.patient.ownerPhone) +
      kvRow('Procedimento', data.patient.procedure, 'Cirurgião(ã)', data.patient.surgeon) +
      kvRow('Clínica / Local', data.header.clinic, 'Horário', data.header.startTime + ' às ' + data.header.endTime + durPart);

    parts.push(wTable(idCols, idRows, { padT: 60, padB: 60, padL: 90, padR: 90 }));

    // -----------------------------------------------------------------------
    // 2. Avaliação Pré-Anestésica & Classificação ASA
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('2. AVALIAÇÃO PRÉ-ANESTÉSICA & CLASSIFICAÇÃO ASA'));

    var asaColors = getAsaColors(data.preAnesthetic.asaLabel, data.preAnesthetic.isEmergency);
    var asaRuns =
      wRun('Classificação de Risco:  ', { bold: true, color: PALETTE.MUTED, sz: 17 }) +
      wRun('  ' + data.preAnesthetic.asaLabel + '  ', {
        bold: true,
        color: asaColors.fg,
        sz: 20,
        highlightBg: asaColors.bg
      });

    if (data.preAnesthetic.isEmergency) {
      asaRuns += wRun('   ', { sz: 17 }) +
        wRun('  EMERGÊNCIA  ', { bold: true, color: 'FFFFFF', sz: 18, highlightBg: 'DC2626' });
    }

    parts.push(wTable(
      [CONTENT_W],
      wRow(wCell(wPara(asaRuns, { after: 0 }), { w: CONTENT_W, fill: PALETTE.ZEBRA_BG })),
      { borderColor: asaColors.border, padT: 80, padB: 80, padL: 120, padR: 120 }
    ));

    parts.push(wPara('', { before: 0, after: 40 }));

    var preRows =
      kvRow('Jejum', data.preAnesthetic.fasting, 'Hidratação', data.preAnesthetic.hydration) +
      kvRow('Mucosas / TPC', data.preAnesthetic.mucous + ' • TPC: ' + data.preAnesthetic.tpc, 'Ausculta', data.preAnesthetic.auscultation) +
      kvRow('Basais (FC / FR)', data.preAnesthetic.baselineHR + ' | ' + data.preAnesthetic.baselineRR, 'PA / Temp / Glic.', data.preAnesthetic.baselineBP + ' | ' + data.preAnesthetic.baselineTemp + ' | ' + data.preAnesthetic.glucose) +
      kvRow('Via Aérea / TET', data.preAnesthetic.airway, 'Exames Pré-Op', data.preAnesthetic.exams) +
      kvRow('Comorbidades', data.preAnesthetic.comorbidities, 'Alergias', data.preAnesthetic.allergies);

    if (data.preAnesthetic.notes) {
      preRows += wRow(
        wCell(wPara(wRun('Obs. Pré-Anestésica', { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[0], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(data.preAnesthetic.notes, { color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[1] + idCols[2] + idCols[3], gridSpan: 3, fill: PALETTE.WHITE })
      );
    }

    parts.push(wTable(idCols, preRows, { padT: 60, padB: 60, padL: 90, padR: 90 }));

    // -----------------------------------------------------------------------
    // 3. Protocolo Farmacológico (MPA, Indução, CRI, Manutenção)
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('3. PROTOCOLO FARMACOLÓGICO'));

    // Soma das colunas = 9638 twips
    var drugCols = [2100, 1100, 1250, 750, 1450, 888, 2100];
    var drugHeaders = ['Fármaco', 'Conc.', 'Dose', 'Via', 'Vol. / Taxa', 'Hora', 'Observações'];

    var hasAnyDrug = false;
    for (var g = 0; g < data.drugs.length; g++) {
      if (data.drugs[g].items.length > 0) {
        hasAnyDrug = true;
        break;
      }
    }

    if (!hasAnyDrug) {
      parts.push(wPara(wRun('Nenhum fármaco registrado neste caso.', { italic: true, color: PALETTE.MUTED, sz: 17 }), { after: 80 }));
    } else {
      for (var pIdx = 0; pIdx < data.drugs.length; pIdx++) {
        var grp = data.drugs[pIdx];
        if (!grp.items.length) continue;

        parts.push(subHeading(grp.title));

        var hdrCells = '';
        for (var h = 0; h < drugHeaders.length; h++) {
          hdrCells += wCell(
            wPara(wRun(drugHeaders[h], { bold: true, color: PALETTE.WHITE, sz: 15 }), { after: 0, jc: h >= 2 && h <= 5 ? 'center' : 'left' }),
            { w: drugCols[h], fill: PALETTE.TEAL }
          );
        }
        var tblRows = wRow(hdrCells, { isHeader: true });

        for (var dIdx = 0; dIdx < grp.items.length; dIdx++) {
          var item = grp.items[dIdx];
          var rowBg = (dIdx % 2 === 1) ? PALETTE.ZEBRA_BG : PALETTE.WHITE;
          var vals = [item.name, item.concentration, item.dose, item.route, item.volumeRate, item.time, item.notes];
          var cells = '';
          for (var cIdx = 0; cIdx < vals.length; cIdx++) {
            cells += wCell(
              wPara(
                wRun(vals[cIdx], { bold: cIdx === 0, color: PALETTE.TEXT, sz: 16 }),
                { after: 0, jc: cIdx >= 2 && cIdx <= 5 ? 'center' : 'left' }
              ),
              { w: drugCols[cIdx], fill: rowBg }
            );
          }
          tblRows += wRow(cells);
        }

        parts.push(wTable(drugCols, tblRows, { padT: 55, padB: 55, padL: 75, padR: 75 }));
      }
    }

    // -----------------------------------------------------------------------
    // 4. Gráfico Multiparamétrico Transoperatório
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('4. GRÁFICO MULTIPARAMÉTRICO TRANSOPERATÓRIO'));

    if (chartInfo) {
      var cx = 5943600; // ~16.51 cm em EMUs (6.5 inches)
      var cy = Math.round(cx * (chartInfo.height / chartInfo.width));
      var maxCy = 7000000; // ~19.4 cm altura máxima segura na página A4
      if (cy > maxCy) {
        cy = maxCy;
        cx = Math.round(cy * (chartInfo.width / chartInfo.height));
      }
      if (cy < 500000) cy = 500000;

      var drawingXml =
        '<w:r>' +
          '<w:drawing>' +
            '<wp:inline distT="0" distB="0" distL="0" distR="0">' +
              '<wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
              '<wp:effectExtent l="0" t="0" r="0" b="0"/>' +
              '<wp:docPr id="1" name="Grafico Multiparametrico"/>' +
              '<wp:cNvGraphicFramePr>' +
                '<a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>' +
              '</wp:cNvGraphicFramePr>' +
              '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
                '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                  '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                    '<pic:nvPicPr>' +
                      '<pic:cNvPr id="1" name="chart.' + chartInfo.ext + '"/>' +
                      '<pic:cNvPicPr/>' +
                    '</pic:nvPicPr>' +
                    '<pic:blipFill>' +
                      '<a:blip r:embed="rId4"/>' +
                      '<a:stretch><a:fillRect/></a:stretch>' +
                    '</pic:blipFill>' +
                    '<pic:spPr>' +
                      '<a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
                      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
                    '</pic:spPr>' +
                  '</pic:pic>' +
                '</a:graphicData>' +
              '</a:graphic>' +
            '</wp:inline>' +
          '</w:drawing>' +
        '</w:r>';

      parts.push(wPara(drawingXml, { jc: 'center', before: 40, after: 40 }));
      parts.push(wPara(
        wRun('Figura 1: Evolução temporal dos parâmetros vitais transoperatórios.', { italic: true, color: PALETTE.MUTED, sz: 15 }),
        { jc: 'center', after: 80 }
      ));
    } else {
      parts.push(wPara(
        wRun('Gráfico não anexado a esta exportação.', { italic: true, color: PALETTE.MUTED, sz: 17 }),
        { after: 80 }
      ));
    }

    // -----------------------------------------------------------------------
    // 5. Registro Cronológico de Parâmetros & Eventos
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('5. REGISTRO CRONOLÓGICO DE PARÂMETROS & EVENTOS'));

    if (!data.monitoring.length) {
      parts.push(wPara(wRun('Nenhum registro cronológico de monitoramento lançado.', { italic: true, color: PALETTE.MUTED, sz: 17 }), { after: 60 }));
    } else {
      // 11 colunas somando exatamente 9638 twips
      var monCols = [720, 560, 620, 620, 1280, 660, 680, 660, 680, 1080, 2078];
      var monHeaders = ['Hora', 'Min', 'FC', 'FR', 'PAS/PAM/PAD', 'SpO2', 'EtCO2', 'Temp', 'Vap%', 'Plano', 'Obs.'];

      var monHdrCells = '';
      for (var mh = 0; mh < monHeaders.length; mh++) {
        monHdrCells += wCell(
          wPara(wRun(monHeaders[mh], { bold: true, color: PALETTE.WHITE, sz: 14 }), { after: 0, jc: mh === 10 ? 'left' : 'center' }),
          { w: monCols[mh], fill: PALETTE.TEAL }
        );
      }
      var monRowsXml = wRow(monHdrCells, { isHeader: true });

      for (var mr = 0; mr < data.monitoring.length; mr++) {
        var row = data.monitoring[mr];
        var mBg = (mr % 2 === 1) ? PALETTE.ZEBRA_BG : PALETTE.WHITE;
        var mVals = [row.time, row.min, row.hr, row.rr, row.bp, row.spo2, row.etco2, row.temp, row.vap, row.plane, row.notes || '—'];
        var mCells = '';
        for (var mc = 0; mc < mVals.length; mc++) {
          mCells += wCell(
            wPara(
              wRun(mVals[mc], { bold: mc === 0, color: PALETTE.TEXT, sz: 14 }),
              { after: 0, jc: mc === 10 ? 'left' : 'center' }
            ),
            { w: monCols[mc], fill: mBg }
          );
        }
        monRowsXml += wRow(mCells);
      }

      parts.push(wTable(monCols, monRowsXml, { padT: 45, padB: 45, padL: 50, padR: 50 }));
    }

    if (data.events.length) {
      parts.push(subHeading('Eventos Cirúrgicos & Intercorrências'));
      var evCols = [900, 750, 2100, 5888]; // soma = 9638
      var evHdrs = ['Hora', 'Min', 'Tipo / Categoria', 'Descrição'];
      var evHdrCells = '';
      for (var eh = 0; eh < evHdrs.length; eh++) {
        evHdrCells += wCell(
          wPara(wRun(evHdrs[eh], { bold: true, color: PALETTE.WHITE, sz: 15 }), { after: 0, jc: eh < 2 ? 'center' : 'left' }),
          { w: evCols[eh], fill: PALETTE.TEAL_DARK }
        );
      }
      var evRowsXml = wRow(evHdrCells, { isHeader: true });

      for (var er = 0; er < data.events.length; er++) {
        var ev = data.events[er];
        var eBg = (er % 2 === 1) ? PALETTE.ZEBRA_BG : PALETTE.WHITE;
        var eVals = [ev.time, ev.min, ev.type, ev.description];
        var eCells = '';
        for (var ec = 0; ec < eVals.length; ec++) {
          eCells += wCell(
            wPara(wRun(eVals[ec], { bold: ec === 2, color: PALETTE.TEXT, sz: 15 }), { after: 0, jc: ec < 2 ? 'center' : 'left' }),
            { w: evCols[ec], fill: eBg }
          );
        }
        evRowsXml += wRow(eCells);
      }
      parts.push(wTable(evCols, evRowsXml, { padT: 50, padB: 50, padL: 70, padR: 70 }));
    }

    // -----------------------------------------------------------------------
    // 6. Pós-Operatório / Observações & Assinatura
    // -----------------------------------------------------------------------
    parts.push(sectionHeading('6. PÓS-OPERATÓRIO / OBSERVAÇÕES & ASSINATURA'));

    var postRows =
      kvRow('Qualidade Recuperação', data.postOp.recovery, 'Escore de Dor', data.postOp.painScore) +
      wRow(
        wCell(wPara(wRun('Analgesia Pós-Op', { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[0], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(data.postOp.analgesia, { color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[1] + idCols[2] + idCols[3], gridSpan: 3, fill: PALETTE.WHITE })
      ) +
      wRow(
        wCell(wPara(wRun('Recomendações / Alta', { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[0], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(data.postOp.discharge, { color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[1] + idCols[2] + idCols[3], gridSpan: 3, fill: PALETTE.WHITE })
      ) +
      wRow(
        wCell(wPara(wRun('Observações Gerais', { bold: true, color: PALETTE.MUTED, sz: 16 }), { after: 0 }), { w: idCols[0], fill: PALETTE.LABEL_BG }) +
        wCell(wPara(wRun(data.postOp.notes, { color: PALETTE.TEXT, sz: 17 }), { after: 0 }), { w: idCols[1] + idCols[2] + idCols[3], gridSpan: 3, fill: PALETTE.WHITE })
      );

    parts.push(wTable(idCols, postRows, { padT: 60, padB: 60, padL: 90, padR: 90 }));

    // Bloco de Assinatura
    parts.push(wPara('', { before: 240, after: 120 }));
    parts.push(wPara(
      wRun('____________________________________________________', { color: PALETTE.MUTED, sz: 18 }),
      { jc: 'center', after: 30, keepNext: true }
    ));
    parts.push(wPara(
      wRun(data.header.anesthetist, { bold: true, color: PALETTE.TEXT, sz: 19 }),
      { jc: 'center', after: 20, keepNext: true }
    ));
    parts.push(wPara(
      wRun('Médico Veterinário Anestesista' + (data.header.crmv ? (' • CRMV: ' + data.header.crmv) : ''), { color: PALETTE.MUTED, sz: 16 }),
      { jc: 'center', after: 20, keepNext: true }
    ));
    parts.push(wPara(
      wRun(data.header.clinic + ' — ' + data.header.date, { italic: true, color: PALETTE.MUTED, sz: 15 }),
      { jc: 'center', after: 0 }
    ));

    var sectPr =
      '<w:sectPr>' +
        '<w:headerReference w:type="default" r:id="rId2"/>' +
        '<w:footerReference w:type="default" r:id="rId3"/>' +
        '<w:footerReference w:type="first" r:id="rId3"/>' +
        '<w:pgSz w:w="11906" w:h="16838"/>' +
        '<w:pgMar w:top="1020" w:right="1134" w:bottom="1020" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>' +
        '<w:cols w:space="708"/>' +
        '<w:titlePg/>' +
        '<w:docGrid w:linePitch="360"/>' +
      '</w:sectPr>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document ' +
        'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
        '<w:body>' + parts.join('') + sectPr + '</w:body>' +
      '</w:document>';
  }

  // =========================================================================
  // Partes Acessórias do Pacote OpenXML
  // =========================================================================

  function buildContentTypesXml(chartInfo) {
    var imgDefault = '';
    if (chartInfo) {
      imgDefault = '<Default Extension="' + chartInfo.ext + '" ContentType="' + chartInfo.contentType + '"/>';
    } else {
      imgDefault = '<Default Extension="png" ContentType="image/png"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        imgDefault +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
        '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
      '</Types>';
  }

  function buildRootRelsXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';
  }

  function buildDocumentRelsXml(chartInfo) {
    var rels =
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>';
    if (chartInfo) {
      rels += '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/chart.' + chartInfo.ext + '"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        rels +
      '</Relationships>';
  }

  function buildStylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:docDefaults>' +
          '<w:rPrDefault>' +
            '<w:rPr>' +
              '<w:rFonts w:ascii="Segoe UI" w:eastAsia="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/>' +
              '<w:color w:val="' + PALETTE.TEXT + '"/>' +
              '<w:sz w:val="18"/>' +
              '<w:szCs w:val="18"/>' +
              '<w:lang w:val="pt-BR" w:eastAsia="pt-BR" w:bidi="pt-BR"/>' +
            '</w:rPr>' +
          '</w:rPrDefault>' +
          '<w:pPrDefault>' +
            '<w:pPr>' +
              '<w:spacing w:after="60" w:line="240" w:lineRule="auto"/>' +
            '</w:pPr>' +
          '</w:pPrDefault>' +
        '</w:docDefaults>' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">' +
          '<w:name w:val="Normal"/>' +
          '<w:qFormat/>' +
        '</w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading1">' +
          '<w:name w:val="heading 1"/>' +
          '<w:basedOn w:val="Normal"/>' +
          '<w:next w:val="Normal"/>' +
          '<w:qFormat/>' +
          '<w:pPr><w:keepNext/><w:spacing w:before="180" w:after="80"/></w:pPr>' +
          '<w:rPr><w:b/><w:color w:val="' + PALETTE.TEAL + '"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>' +
        '</w:style>' +
        '<w:style w:type="table" w:default="1" w:styleId="TableNormal">' +
          '<w:name w:val="Normal Table"/>' +
          '<w:tblPr>' +
            '<w:tblCellMar>' +
              '<w:top w:w="60" w:type="dxa"/>' +
              '<w:left w:w="90" w:type="dxa"/>' +
              '<w:bottom w:w="60" w:type="dxa"/>' +
              '<w:right w:w="90" w:type="dxa"/>' +
            '</w:tblCellMar>' +
          '</w:tblPr>' +
        '</w:style>' +
      '</w:styles>';
  }

  function buildHeaderXml(data) {
    var text = data.header.brandName + '  |  Paciente: ' + data.patient.name +
      '  |  Procedimento: ' + data.patient.procedure + '  |  ' + data.header.date;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        wPara(
          wRun(text, { color: PALETTE.MUTED, sz: 15 }),
          { jc: 'right', after: 40, pBdrBottom: PALETTE.BORDER, pBdrSz: 6 }
        ) +
      '</w:hdr>';
  }

  function buildFooterXml(data) {
    var leftText = data.header.brandName + ' — Ficha Anestésica (' + data.header.date + ')   •   Página ';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:p>' +
          '<w:pPr>' +
            '<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="' + PALETTE.BORDER + '"/></w:pBdr>' +
            '<w:spacing w:before="40" w:after="0"/>' +
            '<w:jc w:val="center"/>' +
          '</w:pPr>' +
          wRun(leftText, { color: PALETTE.MUTED, sz: 15 }) +
          '<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI"/><w:color w:val="' + PALETTE.MUTED + '"/><w:sz w:val="15"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>' +
          wRun(' de ', { color: PALETTE.MUTED, sz: 15 }) +
          '<w:fldSimple w:instr=" NUMPAGES "><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI"/><w:color w:val="' + PALETTE.MUTED + '"/><w:sz w:val="15"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>' +
        '</w:p>' +
      '</w:ftr>';
  }

  // =========================================================================
  // API Pública
  // =========================================================================

  var DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  function generate(caseData, settings, chartPngDataUrl) {
    return new Promise(function (resolve, reject) {
      try {
        if (!AV.ZipBuilder) {
          throw new Error('window.AV.ZipBuilder não carregado.');
        }

        var data = normalizeData(caseData, settings);
        var chartInfo = decodeDataUrl(chartPngDataUrl);

        var files = [
          { name: '[Content_Types].xml', data: buildContentTypesXml(chartInfo) },
          { name: '_rels/.rels', data: buildRootRelsXml() },
          { name: 'word/_rels/document.xml.rels', data: buildDocumentRelsXml(chartInfo) },
          { name: 'word/styles.xml', data: buildStylesXml() },
          { name: 'word/header1.xml', data: buildHeaderXml(data) },
          { name: 'word/footer1.xml', data: buildFooterXml(data) },
          { name: 'word/document.xml', data: buildDocumentXml(data, chartInfo) }
        ];

        if (chartInfo) {
          files.push({ name: 'word/media/chart.' + chartInfo.ext, data: chartInfo.bytes });
        }

        var blob = AV.ZipBuilder.createBlob(files, DOCX_MIME);
        resolve(blob);
      } catch (err) {
        reject(err);
      }
    });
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

  function download(caseData, settings, chartPngDataUrl, customFilename) {
    var data = normalizeData(caseData, settings);
    var fname = customFilename || ('Ficha_' + sanitizeFilename(data.patient.name) + '_' + data.header.date.replace(/\//g, '-') + '.docx');
    return generate(caseData, settings, chartPngDataUrl).then(function (blob) {
      if (typeof document !== 'undefined') {
        triggerDownload(blob, fname);
      }
      return blob;
    });
  }

  AV.ExportDOCX = {
    generate: generate,
    download: download,
    MIME_TYPE: DOCX_MIME
  };
})(typeof window !== 'undefined' ? window : globalThis);
