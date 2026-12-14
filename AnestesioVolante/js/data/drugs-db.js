/**
 * AnestesioVolante - Base Clínica e Farmacológica Veterinária
 * Baseada nas anotações clínicas do usuário: manejo do paciente, faixas fisiológicas
 * por espécie (Cão, Gato, Equino, Ave, Coelho, Porquinho-da-Índia, Hamster, Silvestre),
 * listas de raças, comorbidades, classificação ASA e bulário completo.
 *
 * Sem ES modules (compatível com file:// e PWA offline).
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  var ASA_CLASSES = [
    {
      id: 'ASA I',
      code: 'I',
      title: 'ASA I — Paciente Hígido',
      description: 'Paciente clinicamente saudável, sem doença orgânica, fisiológica, bioquímica ou psíquica subjacente.',
      examples: 'Castração eletiva (OSH/Orquiectomia) em cão ou gato jovem hígido, remoção de tártaro sem doença sistêmica.',
      color: '#10b981',
      bgColor: 'rgba(16, 185, 129, 0.14)'
    },
    {
      id: 'ASA II',
      code: 'II',
      title: 'ASA II — Doença Sistêmica Leve',
      description: 'Paciente com doença sistêmica leve a moderada, bem compensada e sem limitação funcional evidente.',
      examples: 'Obesidade leve, neonato/geriátrico estável, sopro cardíaco grau I-II sem sinais clínicos, fratura fechada simples, diabetes controlada.',
      color: '#3b82f6',
      bgColor: 'rgba(59, 130, 246, 0.14)'
    },
    {
      id: 'ASA III',
      code: 'III',
      title: 'ASA III — Doença Sistêmica Grave Compensada',
      description: 'Paciente com alteração sistêmica importante que limita a atividade ou reduz a reserva fisiológica, porém sem risco iminente de morte.',
      examples: 'Cardiopatia compensada com medicação, anemia moderada, doença renal crônica estágio II-III, piometra estável, desidratação moderada.',
      color: '#f59e0b',
      bgColor: 'rgba(245, 158, 11, 0.14)'
    },
    {
      id: 'ASA IV',
      code: 'IV',
      title: 'ASA IV — Doença Sistêmica Grave com Risco de Vida',
      description: 'Paciente com doença sistêmica grave e descompensada que representa ameaça constante à vida, independentemente da cirurgia.',
      examples: 'Síndrome dilatação-vólvulo gástrica (DVG), sepse/choque séptico, insuficiência cardíaca congestiva descompensada, obstrução uretral grave.',
      color: '#f97316',
      bgColor: 'rgba(249, 115, 22, 0.15)'
    },
    {
      id: 'ASA V',
      code: 'V',
      title: 'ASA V — Paciente Moribundo',
      description: 'Paciente em estado crítico extremo, sem expectativa de sobrevivência por mais de 24 horas sem intervenção cirúrgica imediata.',
      examples: 'Politrauma grave com choque hemorrágico refratário, ruptura de baço/hemoperitônio maciço, trauma cranioencefálico severo com coma.',
      color: '#ef4444',
      bgColor: 'rgba(239, 68, 68, 0.15)'
    }
  ];

  var ASA_E_DESC = 'Modificador "E" (Emergência): Acrescentado a qualquer classe ASA (I-V) quando o atraso no procedimento cirúrgico aumenta significativamente o risco de morte ou perda de órgão/membro (ex.: ASA III-E).';

  /**
   * Espécies, faixas fisiológicas de monitoração (Páginas 1 e 13-19), raças e dicas clínicas.
   */
  var SPECIES_RANGES = {
    canino: {
      id: 'canino',
      label: 'Canino (Cão)',
      sigla: 'CAN',
      icon: '🐕',
      defaultFluidRate: 5,
      glucoseRange: '60 – 100 mg/dL',
      hr: [60, 140],
      rr: [8, 20],
      sbp: [100, 160],
      mbp: [60, 90],
      dbp: [50, 90],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.0, 39.2],
      breeds: [
        'SRD', 'Shih-tzu', 'Poodle', 'Yorkshire Terrier', 'Golden Retriever',
        'Labrador Retriever', 'Bulldog Francês', 'Pug', 'Dachshund (Teckel)',
        'Pinscher', 'Spitz Alemão (Lulu)', 'Pastor Alemão', 'Border Collie',
        'Maltês', 'Rottweiler', 'American Pit Bull', 'Beagle', 'Chihuahua',
        'Lhasa Apso', 'Cocker Spaniel', 'Schnauzer', 'Basset Hound', 'Boxer', 'Outra'
      ],
      monitoringTips: [
        'Acordado: FC 60–160 | FR 10–30 | PAM 80–110 | Temp 38,3–39,2 °C',
        'Alerta anestesia: FC <60 ou >160 | FR <8/apneia | PAS <90 | PAM <60 | SpO₂ <90% | EtCO₂ >50 ou <30 | Temp <36 °C',
        'Glicemia: 60–100 mg/dL (<60 corrigir com glicose 50% diluída 0,5 mL/kg)',
        'Fluido padrão: 5 mL/kg/h (Equipo: >7 kg Macrogotas 20 gts/mL | <7 kg Microgotas 60 gts/mL)'
      ]
    },
    felino: {
      id: 'felino',
      label: 'Felino (Gato)',
      sigla: 'FEL',
      icon: '🐈',
      defaultFluidRate: 3,
      glucoseRange: '70 – 130 mg/dL',
      hr: [100, 200],
      rr: [8, 20],
      sbp: [100, 160],
      mbp: [60, 90],
      dbp: [50, 90],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.0, 39.2],
      breeds: [
        'SRD (Pelo Curto Brasileiro)', 'Persa', 'Siamês', 'Maine Coon',
        'Ragdoll', 'Bengal', 'Sphynx', 'Angorá', 'British Shorthair',
        'Himalaio', 'Azul Russo', 'Outra'
      ],
      monitoringTips: [
        'Acordado: FC 120–220 | FR 20–40 | PAM 80–110 | Temp 38,1–39,2 °C',
        'Alerta anestesia: FC <100 ou >220 | FR <8/apneia | PAS <90 | PAM <60 | SpO₂ <90% | EtCO₂ >50 ou <30 | Temp <36 °C',
        'Glicemia: 70–130 mg/dL | Fluido padrão: 3 mL/kg/h (Microgotas <7 kg)',
        'Lidocaína CRI: dificuldade de metabolizar — evitar na internação.'
      ]
    },
    equino: {
      id: 'equino',
      label: 'Equino (Cavalo)',
      sigla: 'EQU',
      icon: '🐎',
      defaultFluidRate: 5,
      glucoseRange: '70 – 120 mg/dL',
      hr: [28, 44],
      rr: [5, 15],
      sbp: [90, 120],
      mbp: [70, 100],
      dbp: [50, 80],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.0, 38.5],
      breeds: [
        'Quarto de Milha', 'Mangalarga Marchador', 'Crioulo', 'Puro Sangue Inglês',
        'Árabe', 'Appaloosa', 'Campolina', 'Pônei', 'SRD', 'Outra'
      ],
      monitoringTips: [
        'Manter PAM >= 70–80 mmHg (abaixo de 70 mmHg: alto risco de miopatia/neuropatia; acolchoar bem)',
        'ECG Base-Ápice: eletrodos no sulco jugular D e ápice cardíaco (tórax E) + terra',
        'PA invasiva: a. facial transversa ou facial (alt. metatarsal dorsal), zerar no átrio direito; Indireta: base da cauda (20–25%)',
        'Plano leve: ↑ FR/amplitude e movimento ocular | TIVA com cetamina: reflexo palpebral pode permanecer'
      ]
    },
    ave: {
      id: 'ave',
      label: 'Ave (Galinha / Calopsita)',
      sigla: 'AVE',
      icon: '🦜',
      defaultFluidRate: 5,
      glucoseRange: '200 – 400 mg/dL',
      hr: [150, 350],
      rr: [20, 40],
      sbp: [90, 150],
      mbp: [70, 110],
      dbp: [55, 90],
      spo2: [95, 100],
      etco2: [30, 45],
      temp: [39.0, 43.0],
      breeds: [
        'Calopsita', 'Galinha Doméstica', 'Papagaio', 'Periquito Australiano',
        'Arara', 'Canário', 'Agapornis', 'Pombo', 'Outra Ave'
      ],
      monitoringTips: [
        'EtCO₂ (30–45 mmHg sidestream, baixo espaço morto) é preferível à SpO₂ (que subestima)',
        'Doppler: a. ulnar superficial (face ventral da asa) ou a. metatarsal medial',
        'ECG Deriv. II: garras/eletrodos nas asas (patágio) e pernas | Temp: sonda cloacal ou esofágica',
        'Profundidade: reflexo corneano, tônus de asas/pernas e pinçamento do dedo (palpebral não é confiável). Perde calor rápido!'
      ]
    },
    coelho: {
      id: 'coelho',
      label: 'Coelho (Lagomorfo)',
      sigla: 'COE',
      icon: '🐇',
      defaultFluidRate: 4,
      glucoseRange: '75 – 150 mg/dL',
      hr: [130, 300],
      rr: [20, 60],
      sbp: [90, 130],
      mbp: [60, 95],
      dbp: [45, 75],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.0, 40.0],
      breeds: [
        'Mini Lop', 'Lionhead', 'Rex', 'Nova Zelândia', 'Angorá', 'Fuzzy Lop', 'SRD', 'Outro Coelho'
      ],
      monitoringTips: [
        'Acordado: FC 180–250 | FR 40–60 | Temp 38,5–40 °C (<37 °C aquecer)',
        'Respira apenas pelo nariz: máscara bem ajustada | Circuito sem reinalação / v-gel',
        'Doppler: a. auricular central (orelha), radial ou metatarsal | SpO₂: língua, orelha ou pata',
        'Reflexos podem estar falsamente reduzidos (paralisia por medo): avaliar posição do olho e tônus anal'
      ]
    },
    porquinho_india: {
      id: 'porquinho_india',
      label: 'Porquinho-da-Índia',
      sigla: 'PDI',
      icon: '🐹',
      defaultFluidRate: 4,
      glucoseRange: '60 – 125 mg/dL',
      hr: [200, 380],
      rr: [30, 104],
      sbp: [85, 125],
      mbp: [60, 90],
      dbp: [45, 75],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.2, 39.5],
      breeds: [
        'Inglês (Pelo Curto)', 'Abissínio', 'Peruano', 'Sheltie / Silkie', 'Teddy', 'SRD', 'Outro'
      ],
      monitoringTips: [
        'Intubação muito difícil (anatomia orofaríngea): usar máscara facial e circuito sem reinalação',
        'Acordado: FC 230–380 | FR 42–104 (apneia -> ventilar) | Temp 37,2–39,5 °C (perde calor rápido)',
        'Mucosas rosadas, TPC < 2s (pálida/cianótica: intervir) | PAM >= 60 mmHg',
        'Lubrificar os olhos e manter manta térmica'
      ]
    },
    hamster: {
      id: 'hamster',
      label: 'Hamster / Pequeno Roedor',
      sigla: 'HAM',
      icon: '🐭',
      defaultFluidRate: 4,
      glucoseRange: '60 – 150 mg/dL',
      hr: [250, 500],
      rr: [25, 120],
      sbp: [80, 120],
      mbp: [55, 85],
      dbp: [40, 70],
      spo2: [95, 100],
      etco2: [35, 45],
      temp: [37.0, 38.0],
      breeds: [
        'Sírio (Dourado)', 'Anão Russo', 'Roborovski', 'Chinês',
        'Camundongo / Rato (Twister)', 'Gerbil', 'Outro Roedor'
      ],
      monitoringTips: [
        'Manta térmica desde a indução e lubrificar os olhos',
        'FR 35–120 acordado: queda de ~50% pode ser normal sob anestesia geral; observar movimentos torácicos',
        'EtCO₂ em geral inviável (volume corrente ~1 mL); SpO₂ sonda de roedor/pata (pode não ler)',
        'Mucosas rosadas, TPC < 2s (nunca brancas ou azuis)'
      ]
    },
    silvestre: {
      id: 'silvestre',
      label: 'Outro Silvestre / Exótico',
      sigla: 'SIL',
      icon: '🐾',
      defaultFluidRate: 4,
      glucoseRange: 'Variável conforme espécie',
      hr: [60, 220],
      rr: [10, 45],
      sbp: [85, 140],
      mbp: [60, 100],
      dbp: [45, 85],
      spo2: [94, 100],
      etco2: [30, 45],
      temp: [36.5, 39.5],
      breeds: [
        'Ferret (Furão)', 'Chinchila', 'Sagui / Primata', 'Iguana / Réptil',
        'Caprino / Ovino', 'Bovino', 'Suíno / Mini Pig', 'Outro'
      ],
      monitoringTips: [
        'Ajustar faixas de alerta e circuito respiratório conforme porte e fisiologia da espécie'
      ]
    }
  };

  var COMORBIDITIES_LIST = [
    {
      id: 'cardiopatia',
      label: 'Cardiopatia',
      note: 'Evitar sobrecarga volêmica e agentes com intensa depressão miocárdica ou aumento brusco de pós-carga (ex.: alfa-2 em doses altas).'
    },
    {
      id: 'nefropatia',
      label: 'Nefropatia',
      note: 'Manter PAM >= 65-70 mmHg e hidratação adequada; evitar AINEs e fármacos de excreção exclusivamente renal sem ajuste.'
    },
    {
      id: 'hepatopatia',
      label: 'Hepatopatia',
      note: 'Reduzir doses de fármacos de metabolização hepática; preferir remifentanil (não acumula no fígado), propofol titulado e sevoflurano.'
    },
    {
      id: 'endocrinopatia',
      label: 'Endocrinopatia',
      note: 'Monitorar glicemia seriamente (Cães 60-100 | Gatos 70-130 mg/dL), eletrólitos e resposta pressórica.'
    },
    {
      id: 'braquicefalico',
      label: 'Braquicefálico',
      note: 'Pré-oxigenação obrigatória, indução rápida e suave, atrasar extubação até recuperação plena do reflexo de deglutição.'
    },
    {
      id: 'gestante',
      label: 'Gestante',
      note: 'CAM reduzida (~25-40%), risco de regurgitação e compressão aortocava. Evitar alfa-2 se possível.'
    },
    {
      id: 'pediatrico',
      label: 'Pediátrico',
      note: 'Débito cardíaco dependente de FC, baixa reserva de glicogênio e perda de calor rápida. Monitorar glicemia (<60 corrigir) e aquecimento ativo.'
    },
    {
      id: 'geriatrico',
      label: 'Geriátrico',
      note: 'Menor reserva cardiorrespiratória. Titular agentes indutores lentamente (Propofol 1 mg/kg por vez) e usar MPA balanceada.'
    },
    {
      id: 'choque_hipotensao',
      label: 'Choque / Hipotensão',
      note: 'Estabilizar volemia antes da indução; preferir etomidato ou co-indução com fentanil/benzodiazepínico; preparar vasopressores.'
    },
    {
      id: 'anemia',
      label: 'Anemia',
      note: 'Manter PaO2 elevada (FiO2 100%), evitar hipotensão e taquicardia extrema; avaliar hematócrito prévio.'
    },
    {
      id: 'sepse',
      label: 'Sepse',
      note: 'Vasoplegia e disfunção orgânica frequentes. Suporte vasopressor precoce, fluidoterapia guiada e analgesia multimodal.'
    },
    {
      id: 'trauma',
      label: 'Trauma',
      note: 'Avaliar pneumotórax, contusão pulmonar, hemorragia oculta e TCE. Em TCE evitar cetamina isolada.'
    }
  ];

  /**
   * Base de Fármacos completa conforme anotações do PDF + faixas de uso detalhadas.
   */
  var DEFAULT_DRUGS = [
    // ===================== MPA (Puxar sempre o de maior quantidade primeiro) =====================
    {
      id: 'xilazina',
      name: 'Xilazina 2%',
      category: 'mpa',
      concentrationMgMl: 20,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.3,
      doseRangeText: '0,2 – 0,5 mg/kg (Aves: 1–20 mg/kg IM/IV)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Puxar sempre o de maior quantidade primeiro. Alfa-2 (20 mg/mL). Aves: 1–20 mg/kg IM/IV.',
      isDefault: true
    },
    {
      id: 'dexmedetomidina_mpa',
      name: 'Dexmedetomidina',
      category: 'mpa',
      concentrationMgMl: 0.5,
      defaultDoseCanine: 3,
      defaultDoseFeline: 5,
      doseRangeText: '1 – 15 mcg/kg (Conc. 500 mcg/mL = 0,5 mg/mL)',
      defaultUnit: 'mcg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Puxar sempre o de maior quantidade primeiro. Alfa-2 seletivo (500 mcg/mL). Reversível com Atipamezol ou Ioimbina.',
      isDefault: true
    },
    {
      id: 'detomidina_mpa',
      name: 'Detomidina',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.02,
      defaultDoseFeline: 0.02,
      doseRangeText: 'Aves: 0,3 mg/kg IM | Equinos: 0,01–0,04 mg/kg IV',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Alfa-2 (10 mg/mL). Muito usada em aves domésticas (0,3 mg/kg IM) e equinos.',
      isDefault: true
    },
    {
      id: 'acepromazina_02',
      name: 'Acepromazina 0,2%',
      category: 'mpa',
      concentrationMgMl: 2,
      defaultDoseCanine: 0.03,
      defaultDoseFeline: 0.03,
      doseRangeText: '0,01 – 0,05 mg/kg (2 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Fenotiazínico (2 mg/mL). Sem analgesia; atenção à hipotensão em pacientes desidratados ou cardiopatas.',
      isDefault: true
    },
    {
      id: 'acepromazina_1',
      name: 'Acepromazina 1%',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.03,
      defaultDoseFeline: 0.03,
      doseRangeText: '0,01 – 0,05 mg/kg (10 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Apresentação concentrada 10 mg/mL (útil em grandes portes e equinos).',
      isDefault: true
    },
    {
      id: 'diazepam',
      name: 'Diazepam',
      category: 'mpa',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.3,
      doseRangeText: '0,1 – 0,5 mg/kg (Usar 0,3 mg/kg) | Aves: 0,5–1 | Coelhos: 0,5–5 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV (ou IM em silvestres)',
      notes: 'Faixa usual 0,1–0,5 mg/kg (usar 0,3 mg/kg). Aves: 0,5–1 mg/kg IM/IV; Coelhos: 0,5–5 mg/kg IM/IV.',
      isDefault: true
    },
    {
      id: 'midazolam_mpa',
      name: 'Midazolam',
      category: 'mpa',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.3,
      doseRangeText: '0,1 – 0,5 mg/kg (5 ou 1 mg/mL) | Aves: 2 mg/kg | Coelhos: 0,25–2 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV / SC',
      notes: 'Concentração 5 ou 1 mg/mL (ajustar se usar 1 mg/mL). Aves: 2 mg/kg IM; Coelhos: 0,25–2 mg/kg IM/SC/IV.',
      isDefault: true
    },
    {
      id: 'cetamina_mpa',
      name: 'Cetamina (MPA)',
      category: 'mpa',
      concentrationMgMl: 100,
      defaultDoseCanine: 2,
      defaultDoseFeline: 3,
      doseRangeText: '2 – 5 mg/kg (100 mg/mL) | Aves: 15–25 mg/kg | Coelhos: 1–10 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'MPA pequenos: 2–5 mg/kg. Aves: 15–25 mg/kg IM/IV; Coelhos: 1–10 mg/kg IM/IV.',
      isDefault: true
    },
    {
      id: 'metadona',
      name: 'Metadona',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.3,
      doseRangeText: '0,3 – 0,5 mg/kg (Resgate: 0,2–0,5 mg/kg) | Coelhos: 0,2–0,3 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'MPA: 0,3–0,5 mg/kg (10 mg/mL). Resgate analgésico: 0,2–0,5 mg/kg IM/IV. Coelhos: 0,2–0,3 mg/kg.',
      isDefault: true
    },
    {
      id: 'meperidina',
      name: 'Meperidina (Petidina)',
      category: 'mpa',
      concentrationMgMl: 50,
      defaultDoseCanine: 4,
      defaultDoseFeline: 4,
      doseRangeText: '3 – 7 mg/kg (50 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / SC (NÃO fazer IV)',
      notes: 'Faixa 3–7 mg/kg (50 mg/mL). NÃO administrar IV pelo risco de liberação de histamina.',
      isDefault: true
    },
    {
      id: 'butorfanol',
      name: 'Butorfanol',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.4,
      doseRangeText: 'Cães: 0,2–0,6 mg/kg | Gatos: 0,3–0,6 mg/kg (10 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Cães 0,2–0,6 mg/kg | Gatos 0,3–0,6 mg/kg (10 mg/mL). Como antagonista opioide: 0,07–0,2 mg/kg IV.',
      isDefault: true
    },
    {
      id: 'morfina',
      name: 'Morfina',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.4,
      defaultDoseFeline: 0.2,
      doseRangeText: 'Cães: 0,2–1 mg/kg | Gatos: 0,05–0,5 mg/kg | Leve <0,3 | Mod 0,4–0,6 | Sev >0,6',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM (10 ou 1 mg/mL)',
      notes: 'Dor leve <0,3 | Moderada 0,4–0,6 | Severa >0,6 mg/kg. Aves: 2,5–3 mg/kg SC/IV q4h; Coelhos: 0,5–2 mg/kg.',
      isDefault: true
    },
    {
      id: 'maropitant',
      name: 'Maropitant (Cerenia)',
      category: 'mpa',
      concentrationMgMl: 10,
      defaultDoseCanine: 1,
      defaultDoseFeline: 1,
      doseRangeText: '1 mg/kg SC / IV (Coelhos: 1 mg/kg SC/IV)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'SC / IV lento',
      notes: 'Antiemético (10 mg/mL) e adjuvante visceral; reduz êmese induzida por opioides/alfa-2.',
      isDefault: true
    },
    {
      id: 'fentanil_analgesia',
      name: 'Fentanil (Analgesia Bolus)',
      category: 'mpa',
      concentrationMgMl: 0.05,
      defaultDoseCanine: 5,
      defaultDoseFeline: 5,
      doseRangeText: '2 – 10 mcg/kg (Usar 5 mcg/kg) | Conc: 50 mcg/mL (0,05 mg/mL)',
      defaultUnit: 'mcg/kg',
      defaultRoute: 'IV lento',
      notes: 'Analgesia potente (50 mcg/mL). Faixa 2–10 mcg/kg (usar 5 mcg/kg). Pode causar bradicardia e apneia.',
      isDefault: true
    },

    // ===================== INDUÇÃO & CO-INDUÇÃO =====================
    {
      id: 'propofol',
      name: 'Propofol',
      category: 'inducao',
      concentrationMgMl: 10,
      defaultDoseCanine: 4,
      defaultDoseFeline: 4,
      doseRangeText: '3 – 6 mg/kg (Usar 4 mg/kg; titular 1 mg/kg por vez) | Aves: 0,5–9 | Coelhos: 3–10 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento (titulado)',
      notes: 'Usar 4 mg/kg titulando 1 mg/kg por vez (10 mg/mL). Aves: 0,5–9 mg/kg IV; Coelhos: 3–10 mg/kg IV lento.',
      isDefault: true
    },
    {
      id: 'fentanil_inducao',
      name: 'Fentanil (Bolus / Co-indução)',
      category: 'inducao',
      concentrationMgMl: 0.05,
      defaultDoseCanine: 4,
      defaultDoseFeline: 4,
      doseRangeText: '2 – 10 mcg/kg (Usar 4 mcg/kg) | Conc: 50 mcg/mL (0,05 mg/mL)',
      defaultUnit: 'mcg/kg',
      defaultRoute: 'IV lento',
      notes: 'Co-indução/Bolus (50 mcg/mL). Faixa 2–10 mcg/kg (usar 4 mcg/kg). Poupa propofol e atenua resposta à intubação.',
      isDefault: true
    },
    {
      id: 'cetamina_inducao',
      name: 'Cetamina (Co-indução)',
      category: 'inducao',
      concentrationMgMl: 100,
      defaultDoseCanine: 2,
      defaultDoseFeline: 2,
      doseRangeText: '0,5 – 2 mg/kg (Usar 2 mg/kg) | Conc: 100 mg/mL',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Co-indução: 0,5–2 mg/kg (usar 2 mg/kg) associada a benzodiazepínico ou propofol (100 mg/mL).',
      isDefault: true
    },
    {
      id: 'lidocaina_inducao',
      name: 'Lidocaína 2% s/v (Co-indução)',
      category: 'inducao',
      concentrationMgMl: 20,
      defaultDoseCanine: 1.5,
      defaultDoseFeline: 0,
      doseRangeText: '1,5 – 2 mg/kg IV (20 mg/mL) | Gatos: apenas 0,1 mL tópico na glote',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento (Cães)',
      notes: 'Co-indução cães: 1,5–2 mg/kg IV (20 mg/mL). Em felinos evitar IV sistêmico; usar apenas na glote (0,1 mL).',
      isDefault: true
    },
    {
      id: 'midazolam_inducao',
      name: 'Diazepam / Midazolam (Co-indução)',
      category: 'inducao',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.25,
      defaultDoseFeline: 0.25,
      doseRangeText: '0,2 – 0,3 mg/kg (5 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Co-indução: 0,2–0,3 mg/kg IV para reduzir indutor e promover miorrelaxamento.',
      isDefault: true
    },
    {
      id: 'alfaxalona',
      name: 'Alfaxalona',
      category: 'inducao',
      concentrationMgMl: 10,
      defaultDoseCanine: 2,
      defaultDoseFeline: 3,
      doseRangeText: 'Cães: 1,5–3 mg/kg | Gatos: 2–5 mg/kg (10 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento (ou IM gatos)',
      notes: 'Neuroesteroide estável hemodinamicamente (10 mg/mL). Titular em 60 segundos.',
      isDefault: true
    },
    {
      id: 'etomidato',
      name: 'Etomidato',
      category: 'inducao',
      concentrationMgMl: 2,
      defaultDoseCanine: 1.5,
      defaultDoseFeline: 1.5,
      doseRangeText: '1,0 – 2,0 mg/kg (2 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV (após co-indução)',
      notes: 'Indutor de escolha em cardiopatas graves e choque (2 mg/mL). Associar benzodiazepínico antes.',
      isDefault: true
    },

    // ===================== INFUSÃO CONTÍNUA (CRI / TIVA) =====================
    {
      id: 'propofol_tiva',
      name: 'Propofol (Infusão TIVA)',
      category: 'infusao',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.2,
      doseRangeText: '0,1 – 0,6 mg/kg/min (A cada 15 min reduzir 20% da dose) | 10 mg/mL',
      defaultUnit: 'mg/kg/min',
      defaultRoute: 'IV (Bomba de Seringa)',
      notes: 'Faixa 0,1–0,6 mg/kg/min (10 mg/mL). A cada 15 min reduzir 20% da dose em mg/kg. Evitar infusão longa em gatos.',
      isDefault: true
    },
    {
      id: 'fentanil_cri',
      name: 'Fentanil (CRI)',
      category: 'infusao',
      concentrationMgMl: 0.05,
      defaultDoseCanine: 7.5,
      defaultDoseFeline: 5,
      doseRangeText: '5 – 30 mcg/kg/h (FLK: 7,5 mcg/kg/h | Resgate: 5–15 até 30 mcg/kg/h) | 50 mcg/mL',
      defaultUnit: 'mcg/kg/h',
      defaultRoute: 'IV (Bomba Separada ou FLK)',
      notes: 'Conc. 50 mcg/mL (0,05 mg/mL). Usar até 24h pois acumula muito no fígado (alternativa: Remifentanil). Ao associar múltiplas infusões, reduzir doses.',
      isDefault: true
    },
    {
      id: 'lidocaina_cri',
      name: 'Lidocaína 2% s/v (CRI)',
      category: 'infusao',
      concentrationMgMl: 20,
      defaultDoseCanine: 25,
      defaultDoseFeline: 0,
      doseRangeText: '25 – 50 mcg/kg/min (FLK: 25 mcg/kg/min) | Conc: 20.000 mcg/mL (20 mg/mL)',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV (Infusão Contínua)',
      notes: 'Cães: 25–50 mcg/kg/min (20 mg/mL). Gatos têm dificuldade de metabolizar: usar somente no bloco se necessário, evitar internação.',
      isDefault: true
    },
    {
      id: 'cetamina_cri',
      name: 'Cetamina (CRI)',
      category: 'infusao',
      concentrationMgMl: 100,
      defaultDoseCanine: 10,
      defaultDoseFeline: 10,
      doseRangeText: '5 – 20 mcg/kg/min (Sozinha: 20 | Padrão: 10 mcg/kg/min | FLK: 0,5 mg/kg/h)',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV (Infusão Contínua)',
      notes: 'Conc. 100.000 mcg/mL (100 mg/mL). Sozinha: 20 mcg/kg/min; associada (FLK): 0,5 mg/kg/h (= 8,33 mcg/kg/min) ou 10 mcg/kg/min.',
      isDefault: true
    },
    {
      id: 'remifentanil_cri',
      name: 'Remifentanil (CRI)',
      category: 'infusao',
      concentrationMgMl: 0.05,
      defaultDoseCanine: 0.15,
      defaultDoseFeline: 0.15,
      doseRangeText: '0,1 – 0,3 mcg/kg/min (Não acumula no fígado) | 50 mcg/mL',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV (Bomba de Seringa)',
      notes: 'Alternativa ao Fentanil que NÃO acumula no fígado (0,1–0,3 mcg/kg/min). Preparar analgesia antes de desligar.',
      isDefault: true
    },
    {
      id: 'dexmedetomidina_cri',
      name: 'Dexmedetomidina (CRI)',
      category: 'infusao',
      concentrationMgMl: 0.5,
      defaultDoseCanine: 1,
      defaultDoseFeline: 0.5,
      doseRangeText: '0,5 – 2,0 mcg/kg/h (500 mcg/mL = 0,5 mg/mL)',
      defaultUnit: 'mcg/kg/h',
      defaultRoute: 'IV (Bomba de Seringa)',
      notes: 'Sedação e analgesia transoperatória contínua (0,5–2 mcg/kg/h). Reduzir inalatório e monitorar PAM/FC.',
      isDefault: true
    },
    {
      id: 'noradrenalina_cri',
      name: 'Noradrenalina (Vasopressor)',
      category: 'infusao',
      concentrationMgMl: 1,
      defaultDoseCanine: 0.2,
      defaultDoseFeline: 0.2,
      doseRangeText: '0,05 – 1,0 mcg/kg/min (1 mg/mL)',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV Exclusiva (Bomba)',
      notes: 'Titular conforme PAM para hipotensão refratária. Nunca em bolus.',
      isDefault: true
    },
    {
      id: 'dopamina_cri',
      name: 'Dopamina',
      category: 'infusao',
      concentrationMgMl: 5,
      defaultDoseCanine: 5,
      defaultDoseFeline: 5,
      doseRangeText: '5 – 15 mcg/kg/min (5 mg/mL)',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV Exclusiva (Bomba)',
      notes: 'Suporte inotrópico/vasopressor (5–15 mcg/kg/min).',
      isDefault: true
    },
    {
      id: 'dobutamina_cri',
      name: 'Dobutamina',
      category: 'infusao',
      concentrationMgMl: 12.5,
      defaultDoseCanine: 5,
      defaultDoseFeline: 2.5,
      doseRangeText: 'Cães/Equinos: 2–10 mcg/kg/min | Gatos: 1–5 mcg/kg/min',
      defaultUnit: 'mcg/kg/min',
      defaultRoute: 'IV Exclusiva (Bomba)',
      notes: 'Inotrópico beta-1 (12,5 mg/mL). Muito útil em equinos e baixo débito.',
      isDefault: true
    },

    // ===================== MANUTENÇÃO / BLOQUEIOS / RESGATE / ANTAGONISTAS / PÓS-OP =====================
    {
      id: 'isoflurano',
      name: 'Isoflurano',
      category: 'manutencao',
      concentrationMgMl: 0,
      defaultDoseCanine: 1.3,
      defaultDoseFeline: 1.5,
      doseRangeText: 'Cães/Gatos: 1,0–2,0% | Aves: 1,15% | Coelhos: Indução 3–5% / Manut. 1,5–1,75%',
      defaultUnit: '%',
      defaultRoute: 'Inalatória (Vaporizador)',
      notes: 'Manutenção inalatória. Aves: 1,15%; Coelhos: indução 3–5%, manutenção 1,5–1,75%. Reduzir se houver bradicardia/hipotensão.',
      isDefault: true
    },
    {
      id: 'sevoflurano',
      name: 'Sevoflurano',
      category: 'manutencao',
      concentrationMgMl: 0,
      defaultDoseCanine: 2.3,
      defaultDoseFeline: 2.6,
      doseRangeText: 'Cães ~2,3% | Gatos ~2,6% (Usual: 1,8–3,5%)',
      defaultUnit: '%',
      defaultRoute: 'Inalatória (Vaporizador)',
      notes: 'Indução e despertar rápidos com ajuste imediato de plano.',
      isDefault: true
    },
    {
      id: 'oxigenio_100',
      name: 'Oxigênio 100% (Fluxo)',
      category: 'manutencao',
      concentrationMgMl: 0,
      defaultDoseCanine: 1,
      defaultDoseFeline: 1,
      doseRangeText: 'Circular: 20–50 mL/kg/min | Sem reinalação (<7 kg): 150–200 mL/kg/min',
      defaultUnit: 'L/min',
      defaultRoute: 'Inalatória (Fluxômetro)',
      notes: 'Ajustar fluxo conforme circuito respiratório e porte.',
      isDefault: true
    },
    {
      id: 'lidocaina_bloqueio',
      name: 'Lidocaína 2% (Bloqueio Local)',
      category: 'manutencao',
      concentrationMgMl: 20,
      defaultDoseCanine: 4,
      defaultDoseFeline: 2,
      doseRangeText: 'Teto: 7 mg/kg (s/v) | 9 mg/kg (c/v) | Pedículo/Testículo: 4 mg/kg | Glote: 0,1 mL | Coelhos: 2 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'Infiltrativo / Perineural',
      notes: 'Início 2–5 min, efeito 60–120 min (20 mg/mL). Glote: 0,1 mL; Pedículo/Testículo: 4 mg/kg.',
      isDefault: true
    },
    {
      id: 'bupivacaina_05',
      name: 'Bupivacaína 0,5% s/v (Bloqueio)',
      category: 'manutencao',
      concentrationMgMl: 5,
      defaultDoseCanine: 1.5,
      defaultDoseFeline: 1,
      doseRangeText: 'Teto: 2 mg/kg (s/v) | 3 mg/kg (c/v) | Splash Block: 1 mg/kg + 3 partes soro',
      defaultUnit: 'mg/kg',
      defaultRoute: 'Perineural / Epidural / Splash (NUNCA IV)',
      notes: 'Início 15–20 min, efeito 4–6 horas (5 mg/mL). Splash Block: 1 mg/kg + 3 partes de soro, instilar e massagear.',
      isDefault: true
    },
    {
      id: 'epidural_mix',
      name: 'Epidural (Volume por Região)',
      category: 'manutencao',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.2,
      defaultDoseFeline: 0.2,
      doseRangeText: 'MP: 0,2 mL/kg | Ab↓: 0,26 mL/kg | Ab: 0,36 mL/kg | Tx: 0,5 mL/kg | Diluir para 0,25–0,4 mL/kg',
      defaultUnit: 'mL/kg',
      defaultRoute: 'Epidural L7-S1',
      notes: 'Analgesia associada: Morfina 0,1 mg/kg ou Fentanil 5 mcg/kg (diluir com anestésico local/soro para 0,25–0,4 mL/kg).',
      isDefault: true
    },
    {
      id: 'bloqueio_isquiatico',
      name: 'Bloqueio Isquiático',
      category: 'manutencao',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.3,
      doseRangeText: '0,3 mL/kg (Bupivacaína 0,5% / Ropivacaína / Lidocaína)',
      defaultUnit: 'mL/kg',
      defaultRoute: 'Perineural (Nervo Isquiático)',
      notes: 'Volume padrão: 0,3 mL/kg (respeitar dose tóxica total do anestésico local escolhido).',
      isDefault: true
    },
    {
      id: 'bloqueio_femoral',
      name: 'Bloqueio Femoral',
      category: 'manutencao',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.15,
      defaultDoseFeline: 0.15,
      doseRangeText: '0,15 mL/kg (Bupivacaína 0,5% / Ropivacaína / Lidocaína)',
      defaultUnit: 'mL/kg',
      defaultRoute: 'Perineural (Nervo Femoral)',
      notes: 'Volume padrão: 0,15 mL/kg (associar ao bloqueio isquiático para membro pélvico).',
      isDefault: true
    },
    {
      id: 'metadona_resgate',
      name: 'Metadona (Resgate Analgésico)',
      category: 'manutencao',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.3,
      defaultDoseFeline: 0.2,
      doseRangeText: '0,2 – 0,5 mg/kg (IM, IV)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Resgate analgésico trans ou pós-operatório (10 mg/mL).',
      isDefault: true
    },
    {
      id: 'cetamina_resgate',
      name: 'Cetamina (Resgate Analgésico)',
      category: 'manutencao',
      concentrationMgMl: 100,
      defaultDoseCanine: 0.5,
      defaultDoseFeline: 0.5,
      doseRangeText: '0,5 – 1 mg/kg (IM, IV) | 100 mg/mL',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV',
      notes: 'Resgate analgésico em bolus (100 mg/mL).',
      isDefault: true
    },
    {
      id: 'glicose_50',
      name: 'Glicose 50% (Hipoglicemia)',
      category: 'manutencao',
      concentrationMgMl: 500,
      defaultDoseCanine: 0.5,
      defaultDoseFeline: 0.5,
      doseRangeText: '<60 mg/dL transcirúrgico: 0,5 mL/kg | Final (±70): 0,3 mL/kg (diluída)',
      defaultUnit: 'mL/kg',
      defaultRoute: 'IV lento (diluída)',
      notes: 'Sempre administrar glicose 50% diluída. Cães normal 60–100 | Gatos 70–130 mg/dL.',
      isDefault: true
    },
    {
      id: 'atropina',
      name: 'Atropina (Bradicardia + Hipotensão)',
      category: 'manutencao',
      concentrationMgMl: 0.25,
      defaultDoseCanine: 0.03,
      defaultDoseFeline: 0.03,
      doseRangeText: '0,02 – 0,044 mg/kg (Usar 0,03 mg/kg) | Coelhos: 0,1–0,5 mg/kg (ou 0,04)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV / IM',
      notes: 'Reduzir o inalatório primeiro; se persistir bradicardia + hipotensão, usar 0,03 mg/kg.',
      isDefault: true
    },
    {
      id: 'escopolamina',
      name: 'Escopolamina (Bradicardia)',
      category: 'manutencao',
      concentrationMgMl: 20,
      defaultDoseCanine: 0.2,
      defaultDoseFeline: 0.2,
      doseRangeText: '0,2 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV / IM',
      notes: 'Alternativa anticolinérgica para bradicardia + hipotensão persistente após reduzir inalatório.',
      isDefault: true
    },
    {
      id: 'flumazenil',
      name: 'Flumazenil (Antagonista Benzo)',
      category: 'manutencao',
      concentrationMgMl: 0.1,
      defaultDoseCanine: 0.07,
      defaultDoseFeline: 0.07,
      doseRangeText: '0,07 – 0,1 mg/kg IV (ou 1/26 dose Diazepam | 1/13 dose Midazolam) | Coelhos: 0,01–0,1',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Reverte benzodiazepínicos (Diazepam/Midazolam). Pode calcular como 1/26 da dose de Diazepam ou 1/13 da de Midazolam.',
      isDefault: true
    },
    {
      id: 'ioimbina',
      name: 'Ioimbina (Antagonista Alfa-2)',
      category: 'manutencao',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.1,
      defaultDoseFeline: 0.1,
      doseRangeText: '0,1 – 0,15 mg/kg IV, IM',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV / IM',
      notes: 'Reverte agonistas alfa-2 (Xilazina / Dexmedetomidina).',
      isDefault: true
    },
    {
      id: 'atipamezol',
      name: 'Atipamezol (Antagonista Alfa-2)',
      category: 'manutencao',
      concentrationMgMl: 5,
      defaultDoseCanine: 0.1,
      defaultDoseFeline: 0.1,
      doseRangeText: '0,05 – 0,2 mg/kg IV, IM (5 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV lento',
      notes: 'Reverte agonistas alfa-2 seletivamente (Dexmedetomidina / Xilazina).',
      isDefault: true
    },
    {
      id: 'naloxona',
      name: 'Naloxona (Antagonista Opioide)',
      category: 'manutencao',
      concentrationMgMl: 0.4,
      defaultDoseCanine: 0.02,
      defaultDoseFeline: 0.02,
      doseRangeText: '0,004 – 0,04 mg/kg IV (Coelhos: 0,01–0,1 mg/kg IV/IM)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento',
      notes: 'Reverte opioides (0,4 mg/mL). Titular lentamente para não reverter analgesia de forma abrupta.',
      isDefault: true
    },
    {
      id: 'butorfanol_reversor',
      name: 'Butorfanol (Reversor Opioide)',
      category: 'manutencao',
      concentrationMgMl: 10,
      defaultDoseCanine: 0.1,
      defaultDoseFeline: 0.1,
      doseRangeText: '0,07 – 0,2 mg/kg IV',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Antagonista mu / agonista kappa: reverte depressão respiratória de agonistas mu mantendo parte da analgesia.',
      isDefault: true
    },
    {
      id: 'ceftriaxona',
      name: 'Ceftriaxona (Antibiótico)',
      category: 'manutencao',
      concentrationMgMl: 100,
      defaultDoseCanine: 30,
      defaultDoseFeline: 30,
      doseRangeText: '30 mg/kg (1 g diluído em 10 mL = 100 mg/mL) | Coelhos: 40 mg/kg IM / 71 mg/kg IV',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento',
      notes: 'Sempre diluir com água para injeção (1 g em 10 mL = 100 mg/mL). Cuidado com a diluição.',
      isDefault: true
    },
    {
      id: 'cefalotina',
      name: 'Cefalotina (Antibiótico)',
      category: 'manutencao',
      concentrationMgMl: 200,
      defaultDoseCanine: 30,
      defaultDoseFeline: 30,
      doseRangeText: '30 mg/kg (1 g diluído em 5 mL = 200 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Sempre diluir com água para injeção (1 g em 5 mL = 200 mg/mL).',
      isDefault: true
    },
    {
      id: 'enrofloxacino',
      name: 'Enrofloxacino (Antibiótico)',
      category: 'manutencao',
      concentrationMgMl: 100,
      defaultDoseCanine: 5,
      defaultDoseFeline: 5,
      doseRangeText: '2,5 – 5 mg/kg (Usar 5 mg/kg) | Aves: 10–15 | Coelhos: 5–20 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / IV diluído',
      notes: 'Conc. 100 mg/mL (atenção à apresentação 2,5% = 25 mg/mL ou 10% = 100 mg/mL). Gatos não exceder 5 mg/kg/dia.',
      isDefault: true
    },
    {
      id: 'agemoxi',
      name: 'Agemoxi (Amoxicilina LA)',
      category: 'manutencao',
      concentrationMgMl: 150,
      defaultDoseCanine: 0.1,
      defaultDoseFeline: 0.1,
      doseRangeText: '1 mL / 10 kg (0,1 mL/kg)',
      defaultUnit: 'mL/kg',
      defaultRoute: 'SC / IM',
      notes: 'Dose prática: 1 mL para cada 10 kg (× 0,1 mL/kg).',
      isDefault: true
    },
    {
      id: 'clindamicina',
      name: 'Clindamicina (Antibiótico)',
      category: 'manutencao',
      concentrationMgMl: 150,
      defaultDoseCanine: 5,
      defaultDoseFeline: 5,
      doseRangeText: '5 mg/kg IM (150 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM',
      notes: 'Profilaxia odontológica/anaeróbios: 5 mg/kg IM (150 mg/mL).',
      isDefault: true
    },
    {
      id: 'tramadol',
      name: 'Tramadol (Pós-Operatório)',
      category: 'manutencao',
      concentrationMgMl: 50,
      defaultDoseCanine: 4,
      defaultDoseFeline: 2,
      doseRangeText: '2 – 10 mg/kg (50 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IM / SC / IV lento',
      notes: 'Analgésico pós-operatório (50 mg/mL).',
      isDefault: true
    },
    {
      id: 'dipirona',
      name: 'Dipirona (Pós-Operatório)',
      category: 'manutencao',
      concentrationMgMl: 500,
      defaultDoseCanine: 25,
      defaultDoseFeline: 25,
      doseRangeText: '25 mg/kg (500 mg/mL) | Aves: 25 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento / IM',
      notes: 'Analgesia e antitérmico pós-operatório (500 mg/mL).',
      isDefault: true
    },
    {
      id: 'buscopan',
      name: 'Buscopan (Escopolamina + Dipirona)',
      category: 'manutencao',
      concentrationMgMl: 500,
      defaultDoseCanine: 25,
      defaultDoseFeline: 25,
      doseRangeText: '25 mg/kg (500 mg/mL — referência Dipirona)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV lento / IM',
      notes: 'Pós-op fêmea / cólica visceral (500 mg/mL).',
      isDefault: true
    },
    {
      id: 'meloxicam',
      name: 'Meloxicam (Pós-Operatório)',
      category: 'manutencao',
      concentrationMgMl: 2,
      defaultDoseCanine: 0.1,
      defaultDoseFeline: 0.1,
      doseRangeText: '0,1 – 0,2 mg/kg (Usar 0,1 mg/kg) | Aves: 0,1–0,2 | Coelhos: 0,2–0,6 mg/kg',
      defaultUnit: 'mg/kg',
      defaultRoute: 'SC / IV',
      notes: 'AINE (2 mg/mL). Usar 0,1 mg/kg como padrão (evitar se hipotensão, nefropatia ou corticoides).',
      isDefault: true
    },
    {
      id: 'dexametasona',
      name: 'Dexametasona',
      category: 'manutencao',
      concentrationMgMl: 2,
      defaultDoseCanine: 0.15,
      defaultDoseFeline: 0.15,
      doseRangeText: 'Anti-inflamatória: 0,1–0,2 mg/kg IV | Reação alérgica: 1 mg/kg IV (2 mg/mL)',
      defaultUnit: 'mg/kg',
      defaultRoute: 'IV',
      notes: 'Corticoide (2 mg/mL). Não associar com AINEs (Meloxicam).',
      isDefault: true
    }
  ];

  AV.DB = {
    ASA_CLASSES: ASA_CLASSES,
    ASA_E_DESC: ASA_E_DESC,
    SPECIES_RANGES: SPECIES_RANGES,
    COMORBIDITIES_LIST: COMORBIDITIES_LIST,
    DEFAULT_DRUGS: DEFAULT_DRUGS
  };
})(typeof window !== 'undefined' ? window : this);
