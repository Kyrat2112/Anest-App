/**
 * AnestesioVolante - Motor de Cálculos Farmacológicos e Fisiológicos
 * Cálculos precisos de bolus, infusão contínua (CRI), diluição em bolsa/seringa,
 * fluidoterapia (mL/h e gotas/min) e validação de parâmetros vitais.
 *
 * Sem ES modules (compatível com file:// e PWA offline).
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  /**
   * Converte entrada numérica com segurança (aceita vírgula ou ponto).
   */
  function toNum(val) {
    if (val === null || val === undefined || val === '') return NaN;
    if (typeof val === 'number') return isFinite(val) ? val : NaN;
    var normalized = String(val).trim().replace(',', '.');
    var n = Number(normalized);
    return isFinite(n) ? n : NaN;
  }

  /**
   * Arredondamento com precisão clínica:
   * - 3 casas decimais para valores não-nulos < 0.2 (microvolumes em felinos/silvestres)
   * - 2 casas decimais para valores >= 0.2
   */
  function roundClinical(val) {
    var n = toNum(val);
    if (isNaN(n) || n === 0) return 0;
    var abs = Math.abs(n);
    var factor = abs < 0.2 ? 1000 : 100;
    return Math.round((n + Number.EPSILON) * factor) / factor;
  }

  /**
   * Normaliza string de unidade farmacológica.
   */
  function normalizeUnit(unit) {
    return String(unit || '')
      .trim()
      .toLowerCase()
      .replace(/µ/g, 'mc')
      .replace(/ug/g, 'mcg')
      .replace(/\s+/g, '');
  }

  /**
   * Normaliza identificador de espécie para chave de SPECIES_RANGES.
   */
  function normalizeSpecies(species) {
    var s = String(species || '').trim().toLowerCase();
    if (s === 'dog' || s === 'cao' || s === 'cão' || s === 'canino') return 'canino';
    if (s === 'cat' || s === 'gato' || s === 'felino') return 'felino';
    if (s === 'horse' || s === 'cavalo' || s === 'equino') return 'equino';
    if (s === 'bird' || s === 'ave' || s === 'aves' || s === 'galinha' || s === 'calopsita') return 'ave';
    if (s === 'rabbit' || s === 'coelho' || s === 'lagomorfo') return 'coelho';
    if (s === 'guinea_pig' || s === 'porquinho' || s === 'porquinho_india' || s === 'porquinho-da-india') return 'porquinho_india';
    if (s === 'hamster' || s === 'roedor') return 'hamster';
    if (s === 'exotic' || s === 'exotico' || s === 'exótico' || s === 'silvestre') return 'silvestre';
    return s;
  }

  /**
   * Formata volume/dose para exibição clínica.
   * @param {number|string} val
   * @returns {string}
   */
  function formatVolume(val) {
    var n = toNum(val);
    if (isNaN(n) || n === 0) return '0.00';
    if (Math.abs(n) < 0.2) return n.toFixed(3);
    return n.toFixed(2);
  }

  /**
   * Calcula dose total (mg) e volume a aspirar (mL) para administração em bolus.
   * Suporta: mg/kg, mcg/kg, mL/kg (e fallback para mg, mcg, mL fixos).
   *
   * @param {number} weightKg - Peso do paciente em kg
   * @param {number} dose - Dose prescrita
   * @param {string} unit - Unidade ('mg/kg', 'mcg/kg', 'mL/kg')
   * @param {number} concentrationMgMl - Concentração do fármaco em mg/mL
   * @returns {{ totalMg: number, volumeMl: number }}
   */
  function calcBolus(weightKg, dose, unit, concentrationMgMl) {
    var w = toNum(weightKg);
    var d = toNum(dose);
    var conc = toNum(concentrationMgMl);
    var u = normalizeUnit(unit) || 'mg/kg';

    if (isNaN(w) || w <= 0 || isNaN(d) || d < 0) {
      return { totalMg: 0, volumeMl: 0 };
    }

    var totalMg = 0;
    var volumeMl = 0;

    if (u === 'mg/kg') {
      totalMg = w * d;
      volumeMl = (!isNaN(conc) && conc > 0) ? totalMg / conc : 0;
    } else if (u === 'mcg/kg') {
      totalMg = (w * d) / 1000;
      volumeMl = (!isNaN(conc) && conc > 0) ? totalMg / conc : 0;
    } else if (u === 'ml/kg') {
      volumeMl = w * d;
      totalMg = (!isNaN(conc) && conc > 0) ? volumeMl * conc : 0;
    } else if (u === 'mg') {
      totalMg = d;
      volumeMl = (!isNaN(conc) && conc > 0) ? totalMg / conc : 0;
    } else if (u === 'mcg') {
      totalMg = d / 1000;
      volumeMl = (!isNaN(conc) && conc > 0) ? totalMg / conc : 0;
    } else if (u === 'ml') {
      volumeMl = d;
      totalMg = (!isNaN(conc) && conc > 0) ? volumeMl * conc : 0;
    }

    return {
      totalMg: roundClinical(totalMg),
      volumeMl: roundClinical(volumeMl)
    };
  }

  /**
   * Calcula taxa de infusão contínua (CRI).
   * Suporta: mcg/kg/min, mcg/kg/h, mg/kg/h, mg/kg/min, mL/kg/h.
   *
   * @param {number} weightKg
   * @param {number} dose
   * @param {string} unit
   * @param {number} concentrationMgMl
   * @returns {{ mgPerHour: number, rateMlH: number }}
   */
  function calcInfusionRate(weightKg, dose, unit, concentrationMgMl) {
    var w = toNum(weightKg);
    var d = toNum(dose);
    var conc = toNum(concentrationMgMl);
    var u = normalizeUnit(unit) || 'mcg/kg/min';

    if (isNaN(w) || w <= 0 || isNaN(d) || d < 0) {
      return { mgPerHour: 0, rateMlH: 0 };
    }

    var mgPerHour = 0;
    var rateMlH = 0;

    if (u === 'mcg/kg/min') {
      mgPerHour = (w * d * 60) / 1000;
      rateMlH = (!isNaN(conc) && conc > 0) ? mgPerHour / conc : 0;
    } else if (u === 'mcg/kg/h') {
      mgPerHour = (w * d) / 1000;
      rateMlH = (!isNaN(conc) && conc > 0) ? mgPerHour / conc : 0;
    } else if (u === 'mg/kg/h') {
      mgPerHour = w * d;
      rateMlH = (!isNaN(conc) && conc > 0) ? mgPerHour / conc : 0;
    } else if (u === 'mg/kg/min') {
      mgPerHour = w * d * 60;
      rateMlH = (!isNaN(conc) && conc > 0) ? mgPerHour / conc : 0;
    } else if (u === 'ml/kg/h') {
      rateMlH = w * d;
      mgPerHour = (!isNaN(conc) && conc > 0) ? rateMlH * conc : 0;
    }

    return {
      mgPerHour: roundClinical(mgPerHour),
      rateMlH: roundClinical(rateMlH)
    };
  }

  /**
   * Calcula diluição em bolsa de soro ou bomba de seringa para CRI.
   * Exemplo: quanto de fármaco adicionar em uma bolsa de 500 mL correndo a targetFlowMlH
   * para entregar exatamente a dose prescrita.
   *
   * @param {number} weightKg
   * @param {number} dose
   * @param {string} unit
   * @param {number} concentrationMgMl
   * @param {number} bagVolumeMl - Volume total da bolsa ou seringa (mL)
   * @param {number} targetFlowMlH - Vazão desejada da bomba/equipo (mL/h)
   * @returns {{ addDrugMl: number, diluentMl: number, totalMgInBag: number, durationHours: number, exceedsBag: boolean }}
   */
  function calcBagDilution(weightKg, dose, unit, concentrationMgMl, bagVolumeMl, targetFlowMlH) {
    var bagVol = toNum(bagVolumeMl);
    var flow = toNum(targetFlowMlH);
    var conc = toNum(concentrationMgMl);
    var u = normalizeUnit(unit);

    if (isNaN(bagVol) || bagVol <= 0 || isNaN(flow) || flow <= 0) {
      return {
        addDrugMl: 0,
        diluentMl: isNaN(bagVol) || bagVol <= 0 ? 0 : roundClinical(bagVol),
        totalMgInBag: 0,
        durationHours: 0,
        exceedsBag: false
      };
    }

    var inf = calcInfusionRate(weightKg, dose, unit, concentrationMgMl);
    var durationHours = bagVol / flow;
    var totalMgInBag = inf.mgPerHour * durationHours;
    var addDrugMl = 0;

    if (!isNaN(conc) && conc > 0) {
      addDrugMl = totalMgInBag / conc;
    } else if (u === 'ml/kg/h') {
      addDrugMl = inf.rateMlH * durationHours;
    }

    var exceedsBag = addDrugMl > bagVol;
    var diluentMl = Math.max(0, bagVol - addDrugMl);

    return {
      addDrugMl: roundClinical(addDrugMl),
      diluentMl: roundClinical(diluentMl),
      totalMgInBag: roundClinical(totalMgInBag),
      durationHours: roundClinical(durationHours),
      exceedsBag: exceedsBag
    };
  }

  /**
   * Calcula taxa de fluidoterapia transoperatória em mL/h e gotas/min.
   * Macrogotas = 20 gotas/mL | Microgotas = 60 gotas/mL.
   *
   * @param {number} weightKg
   * @param {string} species
   * @param {number} [rateMlKgH] - Opcional; usa taxa cirúrgica padrão da espécie se omitida
   * @returns {{ rateMlKgH: number, rateMlH: number, macroDropsMin: number, microDropsMin: number }}
   */
  function calcFluidRate(weightKg, species, rateMlKgH) {
    var w = toNum(weightKg);
    var sp = normalizeSpecies(species);
    var defaultRates = {
      canino: 5,
      felino: 3,
      equino: 5,
      ave: 5,
      coelho: 4,
      porquinho_india: 4,
      hamster: 4,
      silvestre: 4
    };

    var rate = toNum(rateMlKgH);
    if (isNaN(rate) || rate < 0) {
      rate = defaultRates[sp] !== undefined ? defaultRates[sp] : 5;
    }

    if (isNaN(w) || w <= 0) {
      return {
        rateMlKgH: rate,
        rateMlH: 0,
        macroDropsMin: 0,
        microDropsMin: 0
      };
    }

    var rateMlH = w * rate;
    var macroDropsMin = (rateMlH * 20) / 60;
    var microDropsMin = (rateMlH * 60) / 60;

    return {
      rateMlKgH: roundClinical(rate),
      rateMlH: roundClinical(rateMlH),
      macroDropsMin: Math.round(macroDropsMin * 10) / 10,
      microDropsMin: Math.round(microDropsMin * 10) / 10
    };
  }

  /**
   * Verifica se um parâmetro vital está dentro da faixa fisiológica da espécie.
   *
   * @param {string} species - 'canino' | 'felino' | 'equino' | 'silvestre'
   * @param {string} key - 'hr' | 'rr' | 'sbp' | 'mbp' | 'dbp' | 'spo2' | 'etco2' | 'temp'
   * @param {number|string} value
   * @returns {'normal'|'low'|'high'|'unknown'}
   */
  function checkVitalStatus(species, key, value) {
    var v = toNum(value);
    if (isNaN(v)) return 'unknown';

    var rangesDb = AV.DB && AV.DB.SPECIES_RANGES;
    if (!rangesDb) return 'unknown';

    var sp = normalizeSpecies(species);
    var spRanges = rangesDb[sp];
    if (!spRanges) return 'unknown';

    var range = spRanges[key];
    if (!Array.isArray(range) || range.length < 2) return 'unknown';

    if (v < range[0]) return 'low';
    if (v > range[1]) return 'high';
    return 'normal';
  }

  /**
   * Calcula sugestão de Traqueotubo (Peso * 4 -> Raiz Quadrada) conforme anotações:
   * "Pegar um número maior e um menor."
   */
  function calcEndotrachealTube(weightKg) {
    var w = toNum(weightKg);
    if (isNaN(w) || w <= 0) {
      return { exact: 0, suggested: 0, smaller: 0, larger: 0 };
    }
    var exact = Math.sqrt(w * 4);
    var halfStep = Math.round(exact * 2) / 2;
    if (halfStep < 2) halfStep = 2;
    return {
      exact: Math.round(exact * 100) / 100,
      suggested: halfStep,
      smaller: Math.max(1.5, halfStep - 0.5),
      larger: halfStep + 0.5
    };
  }

  /**
   * Sugere tipo de equipo conforme peso (> 7 kg Macrogotas, <= 7 kg Microgotas).
   */
  function calcEquipoType(weightKg) {
    var w = toNum(weightKg);
    if (isNaN(w) || w <= 0) return 'Macrogotas / Microgotas';
    return w > 7 ? 'Macrogotas (1 mL = 20 gotas)' : 'Microgotas (1 mL = 60 gotas)';
  }

  /**
   * Calcula preparo de bomba de seringa (5, 10, 20 ou 50 mL) para 1 ou múltiplos fármacos (ex: FLK ou LK).
   *
   * @param {number} weightKg
   * @param {number} syringeVolumeMl - Ex: 5, 10, 20, 50
   * @param {number} pumpRateMlH - Vazão programada na bomba (mL/h)
   * @param {Array<{id?:string, name:string, dose:number, unit:string, concentrationMgMl:number}>} drugsArray
   */
  function calcSyringePumpMix(weightKg, syringeVolumeMl, pumpRateMlH, drugsArray) {
    var w = toNum(weightKg);
    var syrVol = toNum(syringeVolumeMl);
    var rate = toNum(pumpRateMlH);
    var list = Array.isArray(drugsArray) ? drugsArray : [];

    if (isNaN(w) || w <= 0 || isNaN(syrVol) || syrVol <= 0 || isNaN(rate) || rate <= 0) {
      return {
        syringeVolumeMl: syrVol || 0,
        pumpRateMlH: rate || 0,
        durationHours: 0,
        items: [],
        totalDrugMl: 0,
        diluentMl: syrVol || 0,
        exceedsSyringe: false
      };
    }

    var durationHours = syrVol / rate;
    var items = [];
    var totalDrugMl = 0;

    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (!d) continue;
      var inf = calcInfusionRate(w, d.dose, d.unit, d.concentrationMgMl);
      var conc = toNum(d.concentrationMgMl);
      var totalMgInSyringe = inf.mgPerHour * durationHours;
      var drugMl = (!isNaN(conc) && conc > 0) ? (totalMgInSyringe / conc) : 0;
      totalDrugMl += drugMl;

      items.push({
        id: d.id || '',
        name: d.name || 'Fármaco',
        dose: toNum(d.dose) || 0,
        unit: d.unit || 'mcg/kg/h',
        concentrationMgMl: conc || 0,
        mgPerHour: roundClinical(inf.mgPerHour),
        pureRateMlH: roundClinical(inf.rateMlH),
        totalMgInSyringe: roundClinical(totalMgInSyringe),
        addDrugMl: roundClinical(drugMl)
      });
    }

    var exceedsSyringe = totalDrugMl > syrVol;
    var diluentMl = Math.max(0, syrVol - totalDrugMl);

    return {
      syringeVolumeMl: roundClinical(syrVol),
      pumpRateMlH: roundClinical(rate),
      durationHours: Math.round(durationHours * 100) / 100,
      items: items,
      totalDrugMl: roundClinical(totalDrugMl),
      diluentMl: roundClinical(diluentMl),
      exceedsSyringe: exceedsSyringe
    };
  }

  /**
   * Recalcula a nova vazão da bomba (mL/h) ao alterar a dose de uma infusão durante a cirurgia.
   * Suporta tanto fármaco puro na seringa quanto fármaco diluído em seringa de X mL!
   */
  function calcAdjustedInfusionRate(weightKg, entry, newDose) {
    var dNew = toNum(newDose);
    if (isNaN(dNew) || dNew < 0 || !entry) return 0;

    // Se estava diluído em seringa/bolsa com vazão base conhecida, a concentração na seringa é fixa:
    // nova_vazão = vazão_base * (nova_dose / dose_base_preparo)
    var baseDose = toNum(entry.basePrepDose != null ? entry.basePrepDose : entry.dose);
    var baseFlow = toNum(entry.basePrepFlowMlH != null ? entry.basePrepFlowMlH : entry.targetFlowMlH);
    var hasDilution = (toNum(entry.bagVolumeMl) > 0) && (baseFlow > 0) && (baseDose > 0) && (toNum(entry.addDrugMl) > 0);

    if (hasDilution) {
      return roundClinical(baseFlow * (dNew / baseDose));
    }

    // Caso puro na bomba (sem diluição): recalcula direto pela concentração original
    var inf = calcInfusionRate(weightKg, dNew, entry.unit, entry.concentrationMgMl);
    return roundClinical(inf.rateMlH);
  }

  AV.Calc = {
    calcBolus: calcBolus,
    calcInfusionRate: calcInfusionRate,
    calcBagDilution: calcBagDilution,
    calcFluidRate: calcFluidRate,
    calcEndotrachealTube: calcEndotrachealTube,
    calcEquipoType: calcEquipoType,
    calcSyringePumpMix: calcSyringePumpMix,
    calcAdjustedInfusionRate: calcAdjustedInfusionRate,
    formatVolume: formatVolume,
    checkVitalStatus: checkVitalStatus,
    roundClinical: roundClinical
  };
})(typeof window !== 'undefined' ? window : this);
