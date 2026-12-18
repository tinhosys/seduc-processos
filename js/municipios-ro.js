// ============================================================================
// BASE TERRITORIAL UNIFICADA DE RONDÔNIA — 52 MUNICÍPIOS, 18 SUPERs,
// DISTRITOS E LOCALIDADES (SEDUC / CAM / RO — v1.187)
// ============================================================================
(function (global) {
  'use strict';

  function normalizarTextoRO(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’']/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  // 18 Superintendências Regionais de Educação (SEDUC-RO)
  const SUPERINTENDENCIAS_RO = [
    {
      codigo: 'SUPER - Porto Velho',
      nivel: 'Super I',
      sede: 'Porto Velho',
      municipios: ['PORTO VELHO', 'CANDEIAS DO JAMARI', 'ITAPUÃ DO OESTE']
    },
    {
      codigo: 'SUPER - Ariquemes',
      nivel: 'Super II',
      sede: 'Ariquemes',
      municipios: ['ARIQUEMES', 'ALTO PARAISO', 'CACAULÂNDIA', 'CUJUBIM', 'MONTE NEGRO', 'RIO CRESPO']
    },
    {
      codigo: 'SUPER - Cacoal',
      nivel: 'Super II',
      sede: 'Cacoal',
      municipios: ['CACOAL', 'MINISTRO ANDREAZZA']
    },
    {
      codigo: 'SUPER - Cerejeiras',
      nivel: 'Super II',
      sede: 'Cerejeiras',
      municipios: ['CEREJEIRAS', 'CABIXI', 'COLORADO DO OESTE', 'CORUMBIARA', 'PIMENTEIRAS DO OESTE']
    },
    {
      codigo: 'SUPER - Guajará-Mirim',
      nivel: 'Super II',
      sede: 'Guajará-Mirim',
      municipios: ['GUAJARÁ MIRIM', 'NOVA MAMORÉ']
    },
    {
      codigo: 'SUPER - Jaru',
      nivel: 'Super II',
      sede: 'Jaru',
      municipios: ['JARU', 'GOVERNADOR JORGE TEIXEIRA', 'THEOBROMA']
    },
    {
      codigo: 'SUPER - Ji-Paraná',
      nivel: 'Super II',
      sede: 'Ji-Paraná',
      municipios: ['JI-PARANÁ', 'ALVORADA DO OESTE', 'PRESIDENTE MEDICI']
    },
    {
      codigo: 'SUPER - Ouro Preto do Oeste',
      nivel: 'Super II',
      sede: 'Ouro Preto do Oeste',
      municipios: ['OURO PRETO DO OESTE', 'MIRANTE DA SERRA', 'NOVA UNIÃO', 'TEIXEIRÓPOLIS', 'URUPÁ', 'VALE DO PARAISO']
    },
    {
      codigo: 'SUPER - Pimenta Bueno',
      nivel: 'Super II',
      sede: 'Pimenta Bueno',
      municipios: ['PIMENTA BUENO', 'PARECIS', 'PRIMAVERA DE RONDÔNIA', 'SÃO FELIPE DO OESTE']
    },
    {
      codigo: 'SUPER - Rolim de Moura',
      nivel: 'Super II',
      sede: 'Rolim de Moura',
      municipios: ['ROLIM DE MOURA', 'CASTANHEIRAS', 'NOVA BRASILÂNDIA DO OESTE', 'NOVO HORIZONTE DO OESTE', 'SANTA LUZIA DO OESTE']
    },
    {
      codigo: 'SUPER - Vilhena',
      nivel: 'Super II',
      sede: 'Vilhena',
      municipios: ['VILHENA', 'CHUPINGUAIA']
    },
    {
      codigo: "SUPER - Alta Floresta D'Oeste",
      nivel: 'Super III',
      sede: "Alta Floresta D'Oeste",
      municipios: ['ALTA FLORESTA DO OESTE', 'ALTO ALEGRE DOS PARECIS']
    },
    {
      codigo: 'SUPER - Buritis',
      nivel: 'Super III',
      sede: 'Buritis',
      municipios: ['BURITIS', 'CAMPO NOVO DE RONDÔNIA', 'NOVA MAMORÉ', 'PORTO VELHO']
    },
    {
      codigo: 'SUPER - Costa Marques',
      nivel: 'Super III',
      sede: 'Costa Marques',
      municipios: ['COSTA MARQUES']
    },
    {
      codigo: "SUPER - Espigão D'Oeste",
      nivel: 'Super III',
      sede: "Espigão D'Oeste",
      municipios: ['ESPIGÃO DO OESTE']
    },
    {
      codigo: 'SUPER - Extrema',
      nivel: 'Super III',
      sede: 'Extrema (Distrito de Porto Velho)',
      municipios: ['PORTO VELHO']
    },
    {
      codigo: 'SUPER - Machadinho do Oeste',
      nivel: 'Super III',
      sede: 'Machadinho do Oeste',
      municipios: ['MACHADINHO D’OESTE', 'VALE DO ANARI']
    },
    {
      codigo: 'SUPER - São Francisco do Guaporé',
      nivel: 'Super III',
      sede: 'São Francisco do Guaporé',
      municipios: ['SÃO FRANCISCO DO GUAPORÉ', 'SÃO MIGUEL DO GUAPORÉ', 'SERINGUEIRAS']
    }
  ];

  // Relação Unificada dos 52 Municípios de Rondônia com Distritos e Localidades (sem misturar SRE com município)
  // Cada item opcionalmente informa `super` quando a jurisdição regional (SRE) difere da sede municipal.
  const MUNICIPIOS_RO_COMPLETO = [
    {
      municipio: 'ALTA FLORESTA DO OESTE',
      superPadrao: "SUPER - Alta Floresta D'Oeste",
      distritos: ["Filadélfia d'Oeste", 'Izidolândia', "Nova Gease d'Oeste", 'Rolim de Moura do Guaporé', "Santo Antônio d'Oeste"],
      localidades: ['Linha 47,5']
    },
    {
      municipio: 'ALTO ALEGRE DOS PARECIS',
      superPadrao: "SUPER - Alta Floresta D'Oeste",
      distritos: ['Distrito Bosco'],
      localidades: ['Linha 110 km 45']
    },
    {
      municipio: 'ALTO PARAISO',
      superPadrao: 'SUPER - Ariquemes',
      distritos: ['Vila Nova'],
      localidades: ['BR-364 (Entrada de Cujubim)', 'Linha LC-107/5']
    },
    {
      municipio: 'ALVORADA DO OESTE',
      superPadrao: 'SUPER - Ji-Paraná',
      distritos: ['Tancredópolis', 'Terra Boa'],
      localidades: []
    },
    {
      municipio: 'ARIQUEMES',
      superPadrao: 'SUPER - Ariquemes',
      distritos: ['Bom Futuro (Garimpo Bom Futuro)', 'Joelândia'],
      localidades: ['Garimpo Bom Futuro']
    },
    {
      municipio: 'BURITIS',
      superPadrao: 'SUPER - Buritis',
      distritos: [],
      localidades: ['Marco Satélite (Linha C-50 km 10)', 'PA São Domingos (Linha 3 km 35)', 'Linha Saracura (km 35)', 'Linha 01 Marco 20']
    },
    {
      municipio: 'CABIXI',
      superPadrao: 'SUPER - Cerejeiras',
      distritos: [],
      localidades: ['Planalto São Luiz (Linha 8 km 14)']
    },
    {
      municipio: 'CACAULÂNDIA',
      superPadrao: 'SUPER - Ariquemes',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'CACOAL',
      superPadrao: 'SUPER - Cacoal',
      distritos: ['Riozinho', 'Divinópolis'],
      localidades: ['TI Sete de Setembro — Aldeia Central', 'TI Sete de Setembro — Aldeia Gapgir', 'TI Sete de Setembro — Aldeia Joaquim', 'TI Sete de Setembro — Aldeia Lobo', 'TI Sete de Setembro — Aldeia Amaral', 'TI Sete de Setembro — Aldeia Napdjan', 'TI Sete de Setembro — Aldeia Lapetanha']
    },
    {
      municipio: 'CAMPO NOVO DE RONDÔNIA',
      superPadrao: 'SUPER - Buritis',
      distritos: ['Rio Branco', 'Vila União', 'Três Coqueiros'],
      localidades: ['Linha 02 / BR-421 (Rio Branco)', 'RO-460 km 30 (Vila União)']
    },
    {
      municipio: 'CANDEIAS DO JAMARI',
      superPadrao: 'SUPER - Porto Velho',
      distritos: ['Rio Preto do Candeias', 'Triunfo'],
      localidades: ['Nova Samuel', 'Linha 04 (Triunfo)']
    },
    {
      municipio: 'CASTANHEIRAS',
      superPadrao: 'SUPER - Rolim de Moura',
      distritos: ['Jardinópolis'],
      localidades: []
    },
    {
      municipio: 'CEREJEIRAS',
      superPadrao: 'SUPER - Cerejeiras',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'CHUPINGUAIA',
      superPadrao: 'SUPER - Vilhena',
      distritos: ['Novo Plano', 'Boa Esperança'],
      localidades: ['Guaporé', 'Corgão', 'Gleba Corumbiara (Linha 105 / Capa 48)']
    },
    {
      municipio: 'COLORADO DO OESTE',
      superPadrao: 'SUPER - Cerejeiras',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'CORUMBIARA',
      superPadrao: 'SUPER - Cerejeiras',
      distritos: ['Vitória da União', 'Verde Seringal', 'Rondolândia (3º Eixo km 20)'],
      localidades: ['Linha 07 (Verde Seringal)']
    },
    {
      municipio: 'COSTA MARQUES',
      superPadrao: 'SUPER - Costa Marques',
      distritos: ['Príncipe da Beira (Forte Príncipe da Beira)', 'São Domingos do Guaporé (km 58)'],
      localidades: ['Comunidade Quilombola Forte Príncipe da Beira', 'BR-429 km 15']
    },
    {
      municipio: 'CUJUBIM',
      superPadrao: 'SUPER - Ariquemes',
      distritos: [],
      localidades: ['Comunidade Castanheira (RO-205, Gleba 08 km 51)']
    },
    {
      municipio: 'ESPIGÃO DO OESTE',
      superPadrao: "SUPER - Espigão D'Oeste",
      distritos: ['Boa Vista do Pacarana', 'Flor da Serra', 'Nova Esperança', 'Novo Paraíso'],
      localidades: []
    },
    {
      municipio: 'GOVERNADOR JORGE TEIXEIRA',
      superPadrao: 'SUPER - Jaru',
      distritos: ['Colina Verde'],
      localidades: []
    },
    {
      municipio: 'GUAJARÁ MIRIM',
      superPadrao: 'SUPER - Guajará-Mirim',
      distritos: ['Iata (Vila do Iata)', 'Surpresa'],
      localidades: ['Resex Rio Ouro Preto / Localidade Sapezal']
    },
    {
      municipio: 'ITAPUÃ DO OESTE',
      superPadrao: 'SUPER - Porto Velho',
      distritos: [],
      localidades: ['Linha B-40 A km 10', 'Linha 623 km 14']
    },
    {
      municipio: 'JARU',
      superPadrao: 'SUPER - Jaru',
      distritos: ['Bom Jesus', 'Santa Cruz da Serra', 'Tarilândia'],
      localidades: []
    },
    {
      municipio: 'JI-PARANÁ',
      superPadrao: 'SUPER - Ji-Paraná',
      distritos: ['Nova Colina', 'Nova Londrina'],
      localidades: ['Aldeia Ikolem (Terra Indígena)', 'Linha 86 km 23']
    },
    {
      municipio: 'MACHADINHO D’OESTE',
      superPadrao: 'SUPER - Machadinho do Oeste',
      distritos: ['Oriente Novo', 'Quinto BEC', 'Tabajara'],
      localidades: []
    },
    {
      municipio: 'MINISTRO ANDREAZZA',
      superPadrao: 'SUPER - Cacoal',
      distritos: [],
      localidades: ['Linha 02 km 18', 'Linha 07']
    },
    {
      municipio: 'MIRANTE DA SERRA',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: [],
      localidades: ['Linha Eletrônica km 72']
    },
    {
      municipio: 'MONTE NEGRO',
      superPadrao: 'SUPER - Ariquemes',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'NOVA BRASILÂNDIA DO OESTE',
      superPadrao: 'SUPER - Rolim de Moura',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'NOVA MAMORÉ',
      superPadrao: 'SUPER - Guajará-Mirim',
      distritos: [
        'Araras',
        { nome: 'Jacinópolis', super: 'SUPER - Buritis' },
        'Nova Dimensão',
        'Nova Marechal Rondon',
        'Palmeiras'
      ],
      localidades: ['Aldeia Limão', 'Aldeia Ribeirão', 'Projeto Sidney Girão']
    },
    {
      municipio: 'NOVA UNIÃO',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'NOVO HORIZONTE DO OESTE',
      superPadrao: 'SUPER - Rolim de Moura',
      distritos: ['Migrantinópolis'],
      localidades: []
    },
    {
      municipio: 'OURO PRETO DO OESTE',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: ['Rondominas'],
      localidades: []
    },
    {
      municipio: 'PARECIS',
      superPadrao: 'SUPER - Pimenta Bueno',
      distritos: [],
      localidades: ['Kapa Zero (Linha 90)', 'Kapa 24']
    },
    {
      municipio: 'PIMENTA BUENO',
      superPadrao: 'SUPER - Pimenta Bueno',
      distritos: ['Marco Rondon'],
      localidades: ['Porto Rico', 'Urucumacuã']
    },
    {
      municipio: 'PIMENTEIRAS DO OESTE',
      superPadrao: 'SUPER - Cerejeiras',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'PORTO VELHO',
      superPadrao: 'SUPER - Porto Velho',
      distritos: [
        'Abunã',
        'Calama',
        'Cujubim Grande',
        'Demarcação',
        { nome: 'Extrema', super: 'SUPER - Extrema' },
        'Fortaleza do Abunã',
        'Jaci-Paraná',
        'Mutum-Paraná (Nova Mutum-Paraná)',
        'Nazaré',
        { nome: 'Nova Califórnia', super: 'SUPER - Extrema' },
        { nome: 'Rio Pardo', super: 'SUPER - Buritis' },
        'São Carlos',
        'União Bandeirantes',
        { nome: 'Vista Alegre do Abunã', super: 'SUPER - Extrema' }
      ],
      localidades: [
        { nome: 'Marco Azul I (Ramal do Saracura — Rio Pardo)', super: 'SUPER - Buritis' },
        'Vila Penha / Taquara (BR-425 km 16)',
        'Vila Franciscana',
        'Conceição da Galera',
        'Baixo Madeira (Roncador / Rio Machado)'
      ]
    },
    {
      municipio: 'PRESIDENTE MEDICI',
      superPadrao: 'SUPER - Ji-Paraná',
      distritos: ['Estrela de Rondônia', 'Novo Riachuelo', 'Vila Bandeira Branca', 'Vila Camargo'],
      localidades: ['Boa Esperança']
    },
    {
      municipio: 'PRIMAVERA DE RONDÔNIA',
      superPadrao: 'SUPER - Pimenta Bueno',
      distritos: [],
      localidades: ['Querência do Norte']
    },
    {
      municipio: 'RIO CRESPO',
      superPadrao: 'SUPER - Ariquemes',
      distritos: [],
      localidades: ['Setor Vila Baiana']
    },
    {
      municipio: 'ROLIM DE MOURA',
      superPadrao: 'SUPER - Rolim de Moura',
      distritos: ['Nova Estrela'],
      localidades: ['RO-010']
    },
    {
      municipio: 'SANTA LUZIA DO OESTE',
      superPadrao: 'SUPER - Rolim de Moura',
      distritos: ['Barra de Camaratuba'],
      localidades: []
    },
    {
      municipio: 'SÃO FELIPE DO OESTE',
      superPadrao: 'SUPER - Pimenta Bueno',
      distritos: ['Novo Paraíso'],
      localidades: []
    },
    {
      municipio: 'SÃO FRANCISCO DO GUAPORÉ',
      superPadrao: 'SUPER - São Francisco do Guaporé',
      distritos: [],
      localidades: ['Porto Murtinho (RO-377 km 16)', 'Comunidade Pedras Negras (Rio Guaporé)']
    },
    {
      municipio: 'SÃO MIGUEL DO GUAPORÉ',
      superPadrao: 'SUPER - São Francisco do Guaporé',
      distritos: ['Santana do Guaporé'],
      localidades: []
    },
    {
      municipio: 'SERINGUEIRAS',
      superPadrao: 'SUPER - São Francisco do Guaporé',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'TEIXEIRÓPOLIS',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: [],
      localidades: []
    },
    {
      municipio: 'THEOBROMA',
      superPadrao: 'SUPER - Jaru',
      distritos: ['Vila Palmares do Oeste'],
      localidades: ['Assentamento Palmares', 'RO-133 km 15 TV 04', 'Linha 605 km 45 TV 10', 'Linha 599 km 12']
    },
    {
      municipio: 'URUPÁ',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: [],
      localidades: ['Localidade Nova Estrela']
    },
    {
      municipio: 'VALE DO ANARI',
      superPadrao: 'SUPER - Machadinho do Oeste',
      distritos: [],
      localidades: ['Assentamento Palma Arruda (Linha PA-13)']
    },
    {
      municipio: 'VALE DO PARAISO',
      superPadrao: 'SUPER - Ouro Preto do Oeste',
      distritos: ['Santa Rosa'],
      localidades: ['Linha 614 (Santa Rosa)']
    },
    {
      municipio: 'VILHENA',
      superPadrao: 'SUPER - Vilhena',
      distritos: ['Nova Conquista'],
      localidades: ['Perobal (BR-435 km 48)', 'Cooperfrutos (BR-174 km 15)', 'São Lourenço (BR-364 km 72)']
    }
  ];

  const LISTA_52_MUNICIPIOS_RO_CANONICA = MUNICIPIOS_RO_COMPLETO.map(m => m.municipio);

  function encontrarMunicipioObjRO(mun) {
    if (!mun) return null;
    const n = normalizarTextoRO(mun).split(';')[0].trim();
    return MUNICIPIOS_RO_COMPLETO.find(m => {
      const mn = normalizarTextoRO(m.municipio);
      return mn === n || mn.replace(/'/g, ' ') === n.replace(/'/g, ' ');
    }) || null;
  }

  function encontrarSuperRO(val) {
    if (!val) return null;
    const n = normalizarTextoRO(val).replace(/^super\s*[-–]?\s*/i, '').trim();
    if (!n || n === 'todos' || n === 'todas' || n === 'super regional') return null;
    return SUPERINTENDENCIAS_RO.find(s => {
      const sc = normalizarTextoRO(s.codigo).replace(/^super\s*[-–]?\s*/i, '').trim();
      const ss = normalizarTextoRO(s.sede);
      return sc === n || ss === n || sc.includes(n) || n.includes(sc);
    }) || null;
  }

  function obterSupersParaMunicipiosRO(muns) {
    const arr = Array.isArray(muns) ? muns : (muns ? [muns] : []);
    if (arr.length === 0 || arr.length >= 52) return SUPERINTENDENCIAS_RO;
    const codigos = new Set();
    arr.forEach(mun => {
      const obj = encontrarMunicipioObjRO(mun);
      if (obj) {
        codigos.add(obj.superPadrao);
        (obj.distritos || []).forEach(d => { if (typeof d === 'object' && d.super) codigos.add(d.super); });
        (obj.localidades || []).forEach(l => { if (typeof l === 'object' && l.super) codigos.add(l.super); });
      }
    });
    if (codigos.size === 0) return SUPERINTENDENCIAS_RO;
    return SUPERINTENDENCIAS_RO.filter(s => codigos.has(s.codigo));
  }

  function obterMunicipiosParaSuperRO(superVal) {
    const sObj = encontrarSuperRO(superVal);
    if (!sObj) return [...LISTA_52_MUNICIPIOS_RO_CANONICA];
    return [...sObj.municipios];
  }

  function obterDistritosLocalidadesRO(mun, superVal) {
    const obj = encontrarMunicipioObjRO(mun);
    if (!obj) return { distritos: [], localidades: [] };
    const sObj = encontrarSuperRO(superVal);
    const superFiltro = sObj ? sObj.codigo : '';

    const filtrar = (arr) => (arr || []).map(item => {
      if (typeof item === 'string') return { nome: item, super: obj.superPadrao };
      return { nome: item.nome, super: item.super || obj.superPadrao };
    }).filter(item => !superFiltro || item.super === superFiltro);

    return {
      distritos: filtrar(obj.distritos),
      localidades: filtrar(obj.localidades)
    };
  }

  function obterSuperParaLocalidadeRO(mun, distOuLoc) {
    const obj = encontrarMunicipioObjRO(mun);
    if (!obj) return '';
    if (distOuLoc) {
      const alvo = normalizarTextoRO(distOuLoc);
      const todos = [...(obj.distritos || []), ...(obj.localidades || [])];
      for (const item of todos) {
        const nome = typeof item === 'string' ? item : item.nome;
        const sup = typeof item === 'string' ? obj.superPadrao : (item.super || obj.superPadrao);
        if (normalizarTextoRO(nome) === alvo) return sup;
      }
    }
    return obj.superPadrao;
  }

  global.normalizarTextoRO = normalizarTextoRO;
  global.SUPERINTENDENCIAS_RO = SUPERINTENDENCIAS_RO;
  global.MUNICIPIOS_RO_COMPLETO = MUNICIPIOS_RO_COMPLETO;
  global.LISTA_52_MUNICIPIOS_RO_CANONICA = LISTA_52_MUNICIPIOS_RO_CANONICA;
  global.encontrarMunicipioObjRO = encontrarMunicipioObjRO;
  global.encontrarSuperRO = encontrarSuperRO;
  global.obterSupersParaMunicipiosRO = obterSupersParaMunicipiosRO;
  global.obterMunicipiosParaSuperRO = obterMunicipiosParaSuperRO;
  global.obterDistritosLocalidadesRO = obterDistritosLocalidadesRO;
  global.obterSuperParaLocalidadeRO = obterSuperParaLocalidadeRO;
})(window);
