
// ============================================================
// SEDUC - Formulário Individualizado de Escola (Página & Modal)
// ============================================================

var _escolaEditandoId = null;
function navegarEscolas(p) {
  const tot = Math.ceil(_escolasFiltradas.length / _escolasItensPorPagina) || 1;
  if (p < 1 || p > tot) return;
  _escolasPaginaAtual = p;
  _escolasRenderTabela();
}

function abrirFormEscola(idx) {
  const escola = _escolasFiltradas[idx];
  if (!escola) return;
  _preencherFormEscolaPage(escola);
}

function abrirFormEscolaById(id) {
  let escola = _escolasCache.find(e => e.id === id);
  if (!escola && typeof _mapaCacheEscolas !== 'undefined' && Array.isArray(_mapaCacheEscolas)) {
    escola = _mapaCacheEscolas.find(e => e.id === id);
  }
  if (!escola) {
    if (typeof toast === 'function') toast('Escola não encontrada para edição', 'error');
    return;
  }
  _preencherFormEscolaPage(escola);
}

function novaEscolaForm() {
  _escolaEditandoId = null;
  const form = document.getElementById('form-escola-page-data');
  if (form) form.reset();
  const idEl = document.getElementById('page-escola-id');
  if (idEl) idEl.value = '';

  const titulo = document.getElementById('form-escola-page-titulo');
  if (titulo) titulo.innerHTML = '✨ Nova Escola';
  const sub = document.getElementById('form-escola-page-subtitulo');
  if (sub) sub.textContent = 'Preencha os dados da nova unidade escolar a ser cadastrada';
  const btn = document.getElementById('btn-salvar-escola-page');
  if (btn) btn.textContent = '💾 Salvar Nova Escola';

  if (typeof navegar === 'function') navegar('form-escola');
}

function _preencherFormEscolaPage(escola) {
  _escolaEditandoId = escola.id || null;
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };

  set('page-escola-id', escola.id);
  set('page-escola-nome', escola.nome);
  set('page-escola-municipio', escola.municipio);
  set('page-escola-localizacao', escola.localizacao);
  set('page-escola-inep', escola.codigoInep);
  set('page-escola-codigoSuper', escola.codigoSuper);
  set('page-escola-super', escola.super);
  set('page-escola-diretor', escola.diretor);
  set('page-escola-contatoDiretor', escola.contatoDiretor || escola.telefone);
  set('page-escola-secretario', escola.secretario || '');
  set('page-escola-contatoSecretario', escola.contatoSecretario || '');
  set('page-escola-email', escola.email || '');
  set('page-escola-redesSociais', escola.redesSociais || escola.instagram || escola.facebook || '');
  set('page-escola-telefone', escola.telefone);
  set('page-escola-endereco', escola.endereco);
  set('page-escola-bairro', escola.bairro);
  set('page-escola-complemento', escola.complemento);
  set('page-escola-cep', escola.cep);
  set('page-escola-matriculas', escola.totalMatricula > 0 ? escola.totalMatricula : '');
  set('page-escola-salas', escola.salas > 0 ? escola.salas : '');
  set('page-escola-obs', escola.obs || escola.observacao || '');

  // Atualizar modal também para sincronia
  if (typeof _preencherFormEscola === 'function') _preencherFormEscola(escola);

  const titulo = document.getElementById('form-escola-page-titulo');
  if (titulo) titulo.innerHTML = '✏️ Editar Cadastro da Escola';
  const sub = document.getElementById('form-escola-page-subtitulo');
  if (sub) sub.textContent = (escola.nome || 'Escola') + (escola.municipio ? ' - ' + escola.municipio : '');
  const btn = document.getElementById('btn-salvar-escola-page');
  if (btn) btn.textContent = '💾 Salvar Alterações';

  if (typeof navegar === 'function') navegar('form-escola');
}

async function salvarFormularioEscolaPage(evt) {
  if (evt) evt.preventDefault();
  const id = (document.getElementById('page-escola-id') || {}).value || '';
  const method = id ? 'PUT' : 'POST';
  const base = 'https://seduc-backend.onrender.com';
  const url = base + (id ? '/api/escolas/' + id : '/api/escolas');

  const g = (sel) => { const el = document.getElementById(sel); return el ? el.value.trim() : ''; };
  const data = {
    nome:           g('page-escola-nome'),
    municipio:      g('page-escola-municipio'),
    localizacao:    g('page-escola-localizacao'),
    codigoInep:     g('page-escola-inep'),
    codigoSuper:    g('page-escola-codigoSuper'),
    super:          g('page-escola-super'),
    diretor:        g('page-escola-diretor'),
    contatoDiretor: g('page-escola-contatoDiretor'),
    secretario:     g('page-escola-secretario'),
    contatoSecretario: g('page-escola-contatoSecretario'),
    email:          g('page-escola-email'),
    redesSociais:   g('page-escola-redesSociais'),
    telefone:       g('page-escola-telefone'),
    endereco:       g('page-escola-endereco'),
    bairro:         g('page-escola-bairro'),
    complemento:    g('page-escola-complemento'),
    cep:            g('page-escola-cep'),
    totalMatricula: g('page-escola-matriculas'),
    salas:          g('page-escola-salas'),
    obs:            g('page-escola-obs')
  };

  const btn = document.getElementById('btn-salvar-escola-page');
  if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }

  const token = (typeof getSessionToken === 'function') ? getSessionToken() : (sessionStorage.getItem('sap_session_token') || localStorage.getItem('sap_session_token') || 'active_dev_token');
  const headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (token || 'active_dev_token') };

  try {
    const res = await fetch(url, { method, headers, body: JSON.stringify(data) });
    if (!res.ok) { const e = await res.json(); throw new Error(e.erro || 'Erro ao salvar escola'); }
    if (typeof toast === 'function') toast('Dados da escola salvos com sucesso!', 'success');
    
    _escolasCache = [];
    carregarEscolasAPI(true);
    if (typeof carregarMapaEscolasAPI === 'function') carregarMapaEscolasAPI();

    if (typeof navegar === 'function') navegar('escolas');
  } catch (err) {
    console.error(err);
    if (typeof toast === 'function') toast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '💾 Salvar Alterações'; }
  }
}

// ============================================================
// SEDUC - Módulo de Escolas (ADM ONLY) - v3.0
// ============================================================

var _escolasCache = [];
var _escolasFiltradas = [];
var _escolasPaginaAtual = 1;
var _escolasItensPorPagina = 50;

// ---- HELPERS COMPETENCIA + MODALIDADES v1.0.53 ----
function _normalizarCompetencia(v) {
  if (!v) return '';
  var s = String(v).trim().toLowerCase();
  if (s === 'estadual') return 'Estadual';
  if (s === 'municipal') return 'Municipal';
  if (s === 'federal') return 'Federal';
  return String(v).trim();
}
function _calcTotalAlunos(escola) {
  if (Array.isArray(escola.modalidades) && escola.modalidades.length > 0)
    return escola.modalidades.reduce(function(s,m){ return s+(Number(m.alunos)||0); }, 0);
  if (typeof escola.modalidades === 'string' && escola.modalidades.trim().indexOf('[') === 0) {
    try { var p=JSON.parse(escola.modalidades); if(Array.isArray(p)) return p.reduce(function(s,m){return s+(Number(m.alunos)||0);},0); } catch(e) {}
  }
  return Number(escola.totalMatricula) || 0;
}
function _getModalidades(escola) {
  if (Array.isArray(escola.modalidades) && escola.modalidades.length > 0) return escola.modalidades;
  if (typeof escola.modalidades === 'string' && escola.modalidades.trim().indexOf('[') === 0) {
    try { return JSON.parse(escola.modalidades); } catch(e) {}
  }
  return [];
}
var _COMP_STYLES = {
  'Estadual':  { bg:'rgba(16,185,129,0.15)',color:'#34d399',border:'rgba(16,185,129,0.35)' },
  'Municipal': { bg:'rgba(239,68,68,0.15)', color:'#f87171',border:'rgba(239,68,68,0.35)' },
  'Federal':   { bg:'rgba(59,130,246,0.15)',color:'#60a5fa',border:'rgba(59,130,246,0.35)' }
};
var _MODALIDADES_PADRAO = ['Creche','Educacao Infantil','Ensino Fundamental','Ensino Medio','EJA (Fund.)','EJA (Medio)','AEE','Educacao Profissional'];
function _renderCompetenciaBadge(comp) {
  var c = _normalizarCompetencia(comp);
  var st = _COMP_STYLES[c] || {bg:'rgba(255,255,255,0.06)',color:'var(--text-muted)',border:'rgba(255,255,255,0.1)'};
  return '<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:5px;font-size:11px;font-weight:800;background:'+st.bg+';color:'+st.color+';border:1px solid '+st.border+';white-space:nowrap;">'+(c||comp||'-')+'</span>';
}
function _renderModalidadesGrid(escola) {
  var mods = _getModalidades(escola);
  if (!mods || mods.length === 0) return '<span style="color:var(--text-muted);font-size:11px;">-</span>';
  mods.sort(function(a, b) { return (Number(b.alunos) || 0) - (Number(a.alunos) || 0); });
  return '<div style="display:flex;flex-direction:column;gap:4px;">'+mods.map(function(m){
    return '<span style="display:inline-flex;align-items:center;gap:3px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.25);border-radius:4px;padding:2px 7px;font-size:10px;color:#fca5a5;white-space:nowrap;width:fit-content;"><b style="color:#f0f4ff;">'+(Number(m.alunos)||0)+'</b> '+m.modalidade+'</span>';
  }).join('')+'</div>';
}
function _renderFormModalidadesGrid(containerId, mods) {
  var el = document.getElementById(containerId);
  if (!el) return;
  if (!mods || mods.length === 0) mods = [];
  mods.sort(function(a, b) { return (Number(b.alunos) || 0) - (Number(a.alunos) || 0); });
  el.innerHTML = mods.map(function(m,i){
    var opts = _MODALIDADES_PADRAO.map(function(mp){ return '<option value="'+mp+'"'+(mp===m.modalidade?' selected':'')+'>'+mp+'</option>'; }).join('');
    return '<div class="mod-row" style="display:grid;grid-template-columns:1fr 90px 32px;gap:8px;align-items:center;margin-bottom:6px;">'
      +'<select class="mod-nome form-control" style="background:rgba(0,0,0,0.3);border-color:rgba(239,68,68,0.4);color:#f87171;font-weight:600;padding:7px 10px;">'+opts+'</select>'
      +'<input type="number" class="mod-alunos form-control" value="'+(m.alunos||0)+'" min="0" style="background:rgba(0,0,0,0.3);border-color:rgba(52,211,153,0.4);color:#34d399;font-weight:700;text-align:right;" oninput="_recalcTotalModalidades(\''+containerId+'\')">'
      +'<button type="button" onclick="this.closest(\'.mod-row\').remove();_recalcTotalModalidades(\''+containerId+'\')" style="background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.3);border-radius:6px;color:#f87171;cursor:pointer;font-size:14px;width:32px;height:32px;">x</button>'
      +'</div>';
  }).join('');
  _recalcTotalModalidades(containerId);
}
function _recalcTotalModalidades(containerId) {
  var el = document.getElementById(containerId);
  if (!el) return;
  var total = 0;
  el.querySelectorAll('.mod-alunos').forEach(function(inp){ total += Number(inp.value)||0; });
  var tot = document.getElementById(containerId+'-total');
  if (tot) tot.textContent = 'Total: '+total.toLocaleString('pt-BR')+' alunos';
}
function _adicionarModalidade(containerId) {
  var el = document.getElementById(containerId);
  if (!el) return;
  var row = document.createElement('div');
  row.className = 'mod-row';
  row.style.cssText = 'display:grid;grid-template-columns:1fr 90px 32px;gap:8px;align-items:center;margin-bottom:6px;';
  var opts = _MODALIDADES_PADRAO.map(function(mp){ return '<option value="'+mp+'">'+mp+'</option>'; }).join('');
  row.innerHTML = '<select class="mod-nome form-control" style="background:rgba(0,0,0,0.3);border-color:rgba(239,68,68,0.4);color:#f87171;font-weight:600;padding:7px 10px;">'+opts+'</select>'
    +'<input type="number" class="mod-alunos form-control" value="0" min="0" style="background:rgba(0,0,0,0.3);border-color:rgba(52,211,153,0.4);color:#34d399;font-weight:700;text-align:right;" oninput="_recalcTotalModalidades(\''+containerId+'\')">'
    +'<button type="button" onclick="this.closest(\'.mod-row\').remove();_recalcTotalModalidades(\''+containerId+'\')" style="background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.3);border-radius:6px;color:#f87171;cursor:pointer;font-size:14px;width:32px;height:32px;">x</button>';
  el.appendChild(row);
}
window._normalizarCompetencia  = _normalizarCompetencia;
window._renderCompetenciaBadge = _renderCompetenciaBadge;
window._calcTotalAlunos        = _calcTotalAlunos;
window._adicionarModalidade    = _adicionarModalidade;
window._recalcTotalModalidades = _recalcTotalModalidades;


// ---- INICIALIZAR PÁGINA ----
function iniciarPaginaEscolas() {
  if (_escolasCache.length > 0) {
    _escolasAtualizarUI();
    return;
  }
  carregarEscolasAPI(true);
}

function recarregarEscolas() {
  _escolasCache = [];
  _escolasFiltradas = [];
  carregarEscolasAPI(false);
}

// ---- CARREGAR DA API ----
const MUNICIPIOS_RO = [
  "ALTA FLORESTA DO OESTE", "ALTO ALEGRE DOS PARECIS", "ALTO PARAISO", "ALVORADA DO OESTE", "ARIQUEMES", "BURITIS", "CABIXI", "CACAULÂNDIA", "CACOAL", "CAMPO NOVO DE RONDÔNIA", "CANDEIAS DO JAMARI", "CASTANHEIRAS", "CEREJEIRAS", "CHUPINGUAIA", "COLORADO DO OESTE", "CORUMBIARA", "COSTA MARQUES", "CUJUBIM", "ESPIGÃO DO OESTE", "GOVERNADOR JORGE TEIXEIRA", "GUAJARÁ MIRIM", "ITAPUÃ DO OESTE", "JARU", "JI-PARANÁ", "MACHADINHO D’OESTE", "MINISTRO ANDREAZZA", "MIRANTE DA SERRA", "MONTE NEGRO", "NOVA BRASILÂNDIA DO OESTE", "NOVA MAMORÉ", "NOVA UNIÃO", "NOVO HORIZONTE DO OESTE", "OURO PRETO DO OESTE", "PARECIS", "PIMENTA BUENO", "PIMENTEIRAS DO OESTE", "PORTO VELHO", "PRESIDENTE MEDICI", "PRIMAVERA DE RONDÔNIA", "RIO CRESPO", "ROLIM DE MOURA", "SANTA LUZIA DO OESTE", "SÃO FELIPE DO OESTE", "SÃO FRANCISCO DO GUAPORÉ", "SÃO MIGUEL DO GUAPORÉ", "SERINGUEIRAS", "TEIXEIRÓPOLIS", "THEOBROMA", "URUPÁ", "VALE DO ANARI", "VALE DO PARAISO", "VILHENA"
];

function _parseGvizText(text) {
  try {
    const jsonStr = text.replace(/^[^(]+\(/, '').replace(/\);?\s*$/, '');
    const data = JSON.parse(jsonStr);
    if (!data || !data.table || data.status === 'error') return null;
    if (!data.table.rows || data.table.rows.length === 0) return null;
    return data.table.rows;
  } catch(e) { return null; }
}

function _limparEValidarCNPJ(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/[a-zA-Z]/.test(s)) return ''; // Se contém letras (ex: ALMIRANTE BARROSO), é endereço e não CNPJ
  const digits = s.replace(/\D/g, '');
  if (digits.length === 14 && !/^0+$/.test(digits)) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return '';
}

function _parseRow(row) {
  if (!row.c || row.c.length === 0) return null;
  const val = (idx) => (row.c[idx] && row.c[idx].v !== null && row.c[idx].v !== undefined) ? String(row.c[idx].v).trim() : '';

  const v0 = val(0).toUpperCase();
  const v1 = val(1).toUpperCase();
  const v2 = val(2).toUpperCase();

  // Pula linhas de cabecalho
  if (v0.includes('MUNIC') || v1.includes('CATEGORIA') || v2.includes('NOME DA ESCOLA') || v2.includes('ENTIDADE') || v2.includes('PREFEITURA')) {
    return null;
  }

  // Layout Oficial 68 colunas (Aba ENTIDADES da planilha oficial 1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI):
  // Col 0: Municipio | Col 1: Categoria | Col 2: Nome | Col 3: No Alunos | Col 4: Modalidade | Col 5: INEP | Col 6: CNPJ...
  let municipio = '', categoria = '', nome = '', alunos = 0, modalidadeStr = '', codigoInep = '',
      cnpj = '', endereco = '', bairro = '', complemento = '', cep = '', comp = '',
      linha = '', rodoviaKm = '', sitioRio = '', plusCode = '', superV = '', redesSociais = '',
      telefone = '', email = '', diretor = '', contatoDiretor = '', secretario = '', contatoSecretario = '',
      localidade = 'Urbana', salas = 0, salasAdm = 0, salaAEE = '', banheiros = '', patio = '',
      auditorio = '', refeitorio = '', quadra = '', cozinha = '', depositoSeco = '', depositoPereciveis = '',
      almoxarifadoAdm = '', depositoGeral = '', biblioteca = '', labInfo = '', hall = '', dml = '',
      quadraCoberta = '', quadraPiso = '', acessibilidade = '', ppci = '', fonteAgua = '', energiaSolar = '',
      muradaGradeada = '', tipoAbertura = '', tipoForro = '', tipoPiso = '', tipoTelhado = '', observacoes = '',
      instagram = '', facebook = '', youtube = '', outroSite = '', semRedeSocial = '',
      registradorNome = '', registradorTelefone = '', registradorEmail = '', registradorCargo = '',
      codigoLocalizador = '', dataHoraRegistro = '', usuarioEditor = '', ip = '', dispositivo = '';

  if (val(2) && !/^\d+$/.test(val(2))) {
    municipio         = val(0);
    categoria         = val(1);
    nome              = val(2);
    alunos            = parseInt(val(3).replace(/[^\d]/g, '')) || 0;
    modalidadeStr     = val(4);
    codigoInep        = val(5);
    cnpj              = _limparEValidarCNPJ(val(6));
    endereco          = val(7);
    bairro            = val(8);
    complemento       = val(9);
    cep               = val(10);
    comp              = val(11);
    linha             = val(12);
    rodoviaKm         = val(13);
    sitioRio          = val(14);
    plusCode          = val(15);
    superV            = val(16);
    redesSociais      = val(17);
    telefone          = val(18);
    email             = val(19);
    diretor           = val(20);
    contatoDiretor    = val(21);
    secretario        = val(22);
    contatoSecretario = val(23);
    localidade        = val(24) || 'Urbana';
    salas             = parseInt(val(25).replace(/[^\d]/g, '')) || 0;
    salasAdm          = parseInt(val(26).replace(/[^\d]/g, '')) || 0;
    salaAEE           = val(27);
    banheiros         = val(28);
    patio             = val(29);
    auditorio         = val(30);
    refeitorio        = val(31);
    quadra            = val(32);
    cozinha           = val(33);
    depositoSeco      = val(34);
    depositoPereciveis= val(35);
    almoxarifadoAdm   = val(36);
    depositoGeral     = val(37);
    biblioteca        = val(38);
    labInfo           = val(39);
    hall              = val(40);
    dml               = val(41);
    quadraCoberta     = val(42);
    quadraPiso        = val(43);
    acessibilidade    = val(44);
    ppci              = val(45);
    fonteAgua         = val(46);
    energiaSolar      = val(47);
    muradaGradeada    = val(48);
    tipoAbertura      = val(49);
    tipoForro         = val(50);
    tipoPiso          = val(51);
    tipoTelhado       = val(52);
    observacoes       = val(53);
    instagram         = val(54);
    facebook          = val(55);
    youtube           = val(56);
    outroSite         = val(57);
    semRedeSocial     = val(58);
    registradorNome   = val(59);
    registradorTelefone = val(60);
    registradorEmail  = val(61);
    registradorCargo  = val(62);
    codigoLocalizador = val(63);
    dataHoraRegistro  = val(64);
    usuarioEditor     = val(65);
    ip                = val(66);
    dispositivo       = val(67);
    var rawEspPcd = val(68);
    var alunosLaudadosVal = 0;
    var alunosPcdVal = 0;
    if (rawEspPcd && (rawEspPcd.includes(';') || /pcd/i.test(rawEspPcd) || /especial/i.test(rawEspPcd))) {
      var mEsp = rawEspPcd.match(/especial\s*:\s*(\d+)/i);
      var mPcd = rawEspPcd.match(/pcd\s*:\s*(\d+)/i);
      if (mEsp || mPcd) {
        alunosLaudadosVal = mEsp ? (parseInt(mEsp[1], 10) || 0) : 0;
        alunosPcdVal = mPcd ? (parseInt(mPcd[1], 10) || 0) : 0;
      } else {
        var ptsEsp = rawEspPcd.split(';');
        alunosLaudadosVal = parseInt((ptsEsp[0] || '').replace(/[^\d]/g, ''), 10) || 0;
        alunosPcdVal = parseInt((ptsEsp[1] || '').replace(/[^\d]/g, ''), 10) || 0;
      }
    } else {
      alunosLaudadosVal = parseInt(rawEspPcd.replace(/[^\d]/g, ''), 10) || 0;
    }
    var spdaVal = val(69);
    var ultimaAtualizacaoVal = val(70);
  } else if (val(1) && !/^\d+$/.test(val(1))) {
    // Layout legado de contingencia
    municipio         = val(0);
    nome              = val(1);
    alunos            = parseInt(val(2).replace(/[^\d]/g, '')) || 0;
    modalidadeStr     = val(3);
    codigoInep        = val(4);
    endereco          = val(5);
    bairro            = val(6);
    cep               = val(7);
  } else {
    return null;
  }

  if (!nome || nome.length < 2) return null;

  if (!comp) {
    if (superV && superV.toUpperCase().startsWith('SUPER')) comp = 'Estadual';
    else if (categoria && (categoria.toUpperCase().includes('PREFEITURA') || categoria.toUpperCase().includes('MUNICIPAL'))) comp = 'Municipal';
    else comp = 'Municipal';
  } else {
    const cU = comp.toUpperCase();
    if (cU.includes('ESTADUAL')) comp = 'Estadual';
    else if (cU.includes('MUNICIPAL')) comp = 'Municipal';
    else if (cU.includes('FEDERAL')) comp = 'Federal';
  }

  const id = codigoInep || ('escola_' + Math.random().toString(36).substr(2, 9));

  return {
    id: id,
    categoria: categoria,
    competencia: comp,
    municipio: municipio,
    nome: nome,
    alunosModalidade: alunos,
    alunos: alunos,
    totalMatricula: alunos,
    alunosLaudados: (typeof alunosLaudadosVal !== 'undefined' ? alunosLaudadosVal : 0),
    atendimentoEspecial: (typeof alunosLaudadosVal !== 'undefined' ? alunosLaudadosVal : 0),
    alunosPcd: (typeof alunosPcdVal !== 'undefined' ? alunosPcdVal : 0),
    spda: (typeof spdaVal !== 'undefined' ? spdaVal : ''),
    ultimaAtualizacao: (typeof ultimaAtualizacaoVal !== 'undefined' ? ultimaAtualizacaoVal : ''),
    modalidadeStr: modalidadeStr,
    modalidade: modalidadeStr,
    codigoInep: codigoInep,
    inep: codigoInep,
    cnpj: cnpj,
    endereco: endereco,
    bairro: bairro,
    complemento: complemento,
    cep: cep,
    linha: linha,
    rodoviaKm: rodoviaKm,
    sitioRio: sitioRio,
    plusCode: plusCode,
    super: superV,
    codigoSuper: superV,
    redesSociais: redesSociais,
    telefone: telefone,
    email: email,
    diretor: diretor,
    contatoDiretor: contatoDiretor,
    secretario: secretario,
    contatoSecretario: contatoSecretario,
    salas: salas,
    salasAula: salas,
    salasAdm: salasAdm,
    salaAEE: salaAEE,
    banheiros: banheiros,
    patio: patio,
    patioCoberto: patio,
    auditorio: auditorio,
    refeitorio: refeitorio,
    quadra: quadra,
    acessibilidade: acessibilidade,
    cozinha: cozinha,
    depositoSeco: depositoSeco,
    depositoPereciveis: depositoPereciveis,
    almoxarifadoAdm: almoxarifadoAdm,
    deposito: depositoGeral,
    depositoGeral: depositoGeral,
    biblioteca: biblioteca,
    dml: dml,
    quadraCoberta: quadraCoberta,
    quadraPiso: quadraPiso,
    labInfo: labInfo,
    hall: hall,
    ppci: ppci,
    fonteAgua: fonteAgua,
    energiaSolar: energiaSolar,
    tipoAbertura: tipoAbertura,
    tipoForro: tipoForro,
    tipoPiso: tipoPiso,
    tipoTelhado: tipoTelhado,
    observacoes: observacoes,
    muradaGradeada: muradaGradeada,
    fechamentoPerimetro: muradaGradeada,
    instagram: instagram,
    facebook: facebook,
    youtube: youtube,
    outroSite: outroSite,
    semRedeSocial: semRedeSocial,
    registradorNome: registradorNome,
    registradorTelefone: registradorTelefone,
    registradorEmail: registradorEmail,
    registradorCargo: registradorCargo,
    codigoLocalizador: codigoLocalizador,
    dataHoraRegistro: dataHoraRegistro,
    dataHora: dataHoraRegistro,
    usuarioEditor: usuarioEditor,
    ip: ip,
    dispositivo: dispositivo,
    localidade: localidade || 'Urbana',
    localizacao: localidade || 'Urbana',
    modalidades: modalidadeStr ? [{ modalidade: modalidadeStr, alunos: alunos }] : []
  };
}

async function carregarEscolasAPI(silencioso) {
  const emptyEl   = document.getElementById('escolas-empty');
  const tableWrap = document.getElementById('escolas-table-wrap');
  const badgeEl   = document.getElementById('escolas-badge');

  if (badgeEl) badgeEl.textContent = '⏳ Conectando...';
  if (emptyEl) emptyEl.style.display = 'none';
  if (tableWrap) tableWrap.style.display = 'none';
  
  const toastMsg = (msg, type) => { if(typeof toast === 'function') toast(msg, type); else console.log(msg); };

  const SHEET_ID = '1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI';
  const AGENTE_ACESSO_EMAIL = 'planilha-seduc@gen-lang-client-0043658037.iam.gserviceaccount.com';
  window.AGENTE_ACESSO_EMAIL = AGENTE_ACESSO_EMAIL;
  
  try {
    const escolaMap = new Map();

    const adicionarAoMapa = (item) => {
      if (!item) return;
      const nome = String(item.nome || '').trim();
      if (!nome || nome.length < 2) return;
      const key = (item.codigoInep && String(item.codigoInep).trim().length > 3)
        ? String(item.codigoInep).trim()
        : (nome.toUpperCase() + '|' + String(item.municipio || '').trim().toUpperCase());

      if (!escolaMap.has(key)) {
        escolaMap.set(key, { ...item });
      } else {
        const exist = escolaMap.get(key);
        escolaMap.set(key, { ...exist, ...item });
      }
    };

    // 1. Tentar carregar prioritariamente via GID 0 da nova planilha oficial
    try {
      if (badgeEl) badgeEl.textContent = '⏳ Lendo Planilha Oficial (gid=0)...';
      const urlGid0 = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&gid=0&nocache=${Date.now()}`;
      const resGid0 = await fetch(urlGid0);
      if (resGid0.ok) {
        const textGid0 = await resGid0.text();
        if (textGid0 && !textGid0.includes('<!DOCTYPE') && !textGid0.includes('<html')) {
          const rowsGid0 = _parseGvizText(textGid0);
          if (rowsGid0 && rowsGid0.length > 0) {
            rowsGid0.forEach(r => {
              const parsed = _parseRow(r);
              if (parsed) adicionarAoMapa(parsed);
            });
          }
        }
      }
    } catch(e) {
      console.warn('[Escolas] GVIZ gid=0:', e.message);
    }

    // 2. Se vazio, tentar por nome de aba "ENTIDADES"
    if (escolaMap.size === 0) {
      try {
        if (badgeEl) badgeEl.textContent = '⏳ Lendo Aba ENTIDADES...';
        const urlNome = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent('ENTIDADES')}&nocache=${Date.now()}`;
        const resNome = await fetch(urlNome);
        if (resNome.ok) {
          const textNome = await resNome.text();
          if (textNome && !textNome.includes('<!DOCTYPE') && !textNome.includes('<html')) {
            const rowsNome = _parseGvizText(textNome);
            if (rowsNome && rowsNome.length > 0) {
              rowsNome.forEach(r => {
                const parsed = _parseRow(r);
                if (parsed) adicionarAoMapa(parsed);
              });
            }
          }
        }
      } catch(eNome) {
        console.warn('[Escolas] GVIZ ENTIDADES:', eNome.message);
      }
    }

    // 3. Se vazio, tentar exportação CSV direta (sem autenticação)
    if (escolaMap.size === 0) {
      try {
        if (badgeEl) badgeEl.textContent = '⏳ Buscando via export CSV...';
        const urlCsv = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=0&nocache=${Date.now()}`;
        const resCsv = await fetch(urlCsv);
        if (resCsv.ok) {
          const csvText = await resCsv.text();
          if (csvText && !csvText.includes('<!DOCTYPE') && !csvText.includes('<html')) {
            if (typeof _teParseCsv === 'function') {
              const rowsCsv = _teParseCsv(csvText);
              if (Array.isArray(rowsCsv)) {
                rowsCsv.forEach(item => {
                  adicionarAoMapa({
                    ...item,
                    codigoInep: item.inep || item.codigoInep || '',
                    totalMatricula: parseInt(item.alunos) || 0,
                    salas: parseInt(item.salasAula) || 0
                  });
                });
              }
            }
          }
        }
      } catch(eCsv) {
        console.warn('[Escolas] Export CSV:', eCsv.message);
      }
    }

    // 4. Se vazio, tentar backend seguro /api/escolas
    if (escolaMap.size === 0) {
      try {
        if (badgeEl) badgeEl.textContent = '⏳ Conectando via Agente SEDUC...';
        const baseApi = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'https://seduc-backend.onrender.com';
        const token = (typeof getSessionToken === 'function') ? getSessionToken() : (sessionStorage.getItem('sap_session_token') || 'active_dev_token');
        const resBk = await fetch(`${baseApi}/api/escolas?nocache=${Date.now()}`, {
          headers: { 'Authorization': 'Bearer ' + (token || 'active_dev_token') }
        });
        if (resBk.ok) {
          const jsonBk = await resBk.json();
          const rowsBk = jsonBk.rows || jsonBk || [];
          if (Array.isArray(rowsBk) && rowsBk.length > 0) {
            rowsBk.forEach(e => {
              adicionarAoMapa({
                ...e,
                codigoInep: e.codigoInep || e.inep || '',
                totalMatricula: Number(e.totalMatricula || e.alunos) || 0,
                salas: Number(e.salas || e.salasAula) || 0
              });
            });
          }
        }
      } catch(eBk) {
        console.warn('[Escolas] Backend /api/escolas:', eBk.message);
      }
    }

    // 5. Se vazio e _teCache já tiver dados em memória, reutilizar
    if (escolaMap.size === 0 && window._teCache && Array.isArray(window._teCache) && window._teCache.length > 0) {
      window._teCache.forEach(item => {
        adicionarAoMapa({
          ...item,
          codigoInep: item.inep || item.codigoInep || '',
          totalMatricula: parseInt(item.alunos) || 0,
          salas: parseInt(item.salasAula) || 0
        });
      });
    }

    // 6. Incorporar entidades salvas localmente
    try {
      const salvasLocal = JSON.parse(localStorage.getItem('seduc_entidades_cadastradas_local') || '[]');
      if (Array.isArray(salvasLocal) && salvasLocal.length > 0) {
        salvasLocal.forEach(item => {
          adicionarAoMapa({
            ...item,
            codigoInep: item.inep || item.codigoInep || '',
            totalMatricula: parseInt(item.alunos) || 0,
            salas: parseInt(item.salasAula) || 0
          });
        });
      }
    } catch(eLocal) {
      console.warn('[Escolas] Erro ao mesclar dados locais:', eLocal);
    }

    let mergedSchools = Array.from(escolaMap.values());
    mergedSchools.sort((a, b) => (a.municipio || '').localeCompare(b.municipio || '') || (a.nome || '').localeCompare(b.nome || ''));

    _escolasCache = mergedSchools;
    window._escolasCache = mergedSchools;
    if (typeof window.atualizarMetricasSistemaInfo === 'function') window.atualizarMetricasSistemaInfo();

    const qtdEst = mergedSchools.filter(e => e.competencia === 'Estadual').length;
    const qtdMun = mergedSchools.filter(e => e.competencia === 'Municipal').length;
    if (!silencioso && mergedSchools.length > 0) {
      toastMsg(`✅ ${mergedSchools.length} escolas/entidades carregadas da nova base (${qtdEst} estaduais, ${qtdMun} municipais)`, 'success');
    }

    if (typeof _escolasPopularFiltros === 'function') _escolasPopularFiltros();
    if (typeof filtrarEscolas === 'function') filtrarEscolas(true);
    if (typeof _escolasAtualizarUI === 'function') _escolasAtualizarUI();
    if (typeof carregarMapaEscolasAPI === 'function') carregarMapaEscolasAPI();

    if (mergedSchools.length === 0) {
      if (badgeEl) badgeEl.textContent = '⚠️ Permissão Pendente';
      const emptyMsg = document.getElementById('escolas-empty-msg');
      if (emptyMsg) {
        emptyMsg.innerHTML = `
          <div style="max-width:680px; margin:0 auto; padding:16px 20px; background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.35); border-radius:12px; text-align:left; box-shadow:0 8px 32px rgba(0,0,0,0.4);">
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
              <span style="font-size:24px;">🔗</span>
              <div>
                <div style="font-weight:800; color:#38bdf8; font-size:14px;">Compartilhamento Especial da Planilha (Acesso sem necessidade de senha de e-mail)</div>
                <div style="font-size:11.5px; color:#94a3b8;">Planilha Oficial: <b>1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI</b> (Aba ENTIDADES)</div>
              </div>
            </div>
            <div style="font-size:12.5px; color:#e2e8f0; line-height:1.6; margin-bottom:12px;">
              Para que o sistema acesse a planilha diretamente e sem exigir login individual, siga estes 2 passos no Google Drive:
              <ol style="margin:8px 0 8px 20px; padding:0;">
                <li>Abra a planilha no Google: <a href="https://docs.google.com/spreadsheets/d/1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI/edit?gid=0#gid=0" target="_blank" rel="noopener noreferrer" style="color:#6ee7b7; font-weight:700; text-decoration:underline;">Abrir Planilha Oficial</a></li>
                <li>No canto superior direito, clique no botão azul <b>"Compartilhar"</b> (ícone de cadeado 🔒).</li>
                <li>Na seção <b>"Acesso geral"</b>, altere de <i>"Restrito"</i> para: <b style="color:#34d399;">"Qualquer pessoa com o link"</b> (função: <b>Leitor</b>).</li>
                <li>Clique em <b>"Concluído"</b> e em seguida clique no botão <b>"Recarregar"</b> abaixo.</li>
              </ol>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; border-top:1px solid rgba(255,255,255,0.08); padding-top:10px;">
              <button onclick="carregarEscolasAPI(false)" style="background:linear-gradient(135deg,#10b981,#059669); color:#fff; border:1px solid #34d399; padding:7px 16px; border-radius:6px; font-weight:800; font-size:12px; cursor:pointer;">
                🔄 Testar Conexão / Recarregar
              </button>
              <span style="font-size:11px; color:#94a3b8;">
                Ou adicione a conta de serviço: <code style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; color:#38bdf8;">planilha-seduc@gen-lang-client-0043658037.iam.gserviceaccount.com</code>
              </span>
            </div>
          </div>`;
      }
      if (typeof _escolasEsconderTabela === 'function') _escolasEsconderTabela();
    }

  } catch (err) {
    console.error('Erro ao carregar escolas das planilhas:', err);
    if (badgeEl) badgeEl.textContent = '❌ Erro ao carregar escolas';
    toastMsg('Erro ao conectar com as planilhas do Google', 'error');
  }
}



// =============================================================
// MULTI-SELECT CHECKLIST ENGINE
// =============================================================

// State: which values are selected per field
const _chkSelected = { super: new Set(), municipio: new Set(), competencia: new Set(), localizacao: new Set(), modalidade: new Set() };
// All options per field (full list for search reset)
const _chkAllOptions = { super: [], municipio: [], competencia: [], localizacao: [], modalidade: [] };

// Toggle dropdown open/close
function _escolasToggleDropdown(field) {
  const drop = document.getElementById('chk-drop-' + field);
  if (!drop) return;
  const isOpen = drop.style.display !== 'none';
  // Close all first
  ['super','municipio','competencia','localizacao','modalidade'].forEach(f => {
    const d = document.getElementById('chk-drop-' + f);
    if (d) d.style.display = 'none';
  });
  if (!isOpen) {
    drop.style.display = 'block';
    // Focus search input if present
    const si = drop.querySelector('input[type=text]');
    if (si) setTimeout(() => si.focus(), 50);
  }
}

// Close all when clicking outside
document.addEventListener('click', function(e) {
  if (!e.target.closest('.esc-chk-wrap')) {
    ['super','municipio','competencia','localizacao','modalidade'].forEach(f => {
      const d = document.getElementById('chk-drop-' + f);
      if (d) d.style.display = 'none';
    });
  }
});

// Render a checkbox item inside a dropdown list
function _chkRenderItem(field, value, label) {
  const checked = _chkSelected[field].has(value);
  const id = 'chk-' + field + '-' + value.replace(/[^a-zA-Z0-9]/g, '_');
  return `<label for="${id}" onclick="_chkToggleItem('${field}','${value.replace(/'/g,"\\'")}')"
    style="display:flex;align-items:center;gap:8px;padding:6px 14px;cursor:pointer;font-size:12px;color:#f0f4ff;transition:background 0.15s;"
    onmouseover="this.style.background='rgba(255,255,255,0.06)'" onmouseout="this.style.background=''">
    <span style="width:15px;height:15px;border:1.5px solid rgba(255,255,255,0.3);border-radius:3px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:${checked ? 'rgba(99,102,241,0.8)' : 'transparent'};transition:background 0.15s;">
      ${checked ? '<span style="color:#fff;font-size:10px;line-height:1;">✓</span>' : ''}
    </span>
    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${label}</span>
  </label>`;
}

// Toggle a value's selected state
function _chkToggleItem(field, value) {
  if (_chkSelected[field].has(value)) {
    _chkSelected[field].delete(value);
  } else {
    _chkSelected[field].add(value);
  }
  _chkRenderList(field, _chkAllOptions[field]);
  _chkUpdateLabel(field);
  filtrarEscolas();
}

// Render the list of options into the dropdown
function _chkRenderList(field, options) {
  const list = document.getElementById('chk-list-' + field);
  if (!list) return;
  if (!options || options.length === 0) {
    list.innerHTML = '<div style="padding:8px 14px;color:#64748b;font-size:12px;">Sem opções</div>';
    return;
  }
  list.innerHTML = options.map(opt => _chkRenderItem(field, opt.value, opt.label)).join('');
}

// Filter options when user types in search box inside dropdown
function _escolasFiltrarOpcoes(field, query) {
  const q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const filtered = _chkAllOptions[field].filter(opt => {
    const l = opt.label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return l.includes(q);
  });
  _chkRenderList(field, filtered);
}

// Update the button label to show how many are selected
function _chkUpdateLabel(field) {
  const labelEl = document.getElementById('chk-label-' + field);
  if (!labelEl) return;
  const LABELS = { super: 'SUPER', municipio: 'MUNICÍPIO', competencia: 'COMPETÊNCIA', localizacao: 'LOCALIZAÇÃO', modalidade: 'MODALIDADE' };
  const count = _chkSelected[field].size;
  const btn = document.getElementById('chk-btn-' + field);
  if (count === 0) {
    labelEl.textContent = LABELS[field];
    if (btn) btn.style.borderColor = 'rgba(255,255,255,0.1)';
  } else {
    labelEl.textContent = LABELS[field] + ' (' + count + ')';
    if (btn) btn.style.borderColor = '#6366f1';
  }
}

function _escolasPopularFiltros() {
  const superSet = new Set();
  const munSet   = new Set();
  const locSet   = new Set();
  const compSet  = new Set();
  const modSet   = new Set();

  _escolasCache.forEach(e => {
    if (e.super || e.codigoSuper) superSet.add((e.super || e.codigoSuper).toString().trim());
    if (e.municipio)  munSet.add(e.municipio.trim());
    if (e.localidade) locSet.add(e.localidade.trim());
    else if (e.localizacao) locSet.add(e.localizacao.trim());
    if (e.competencia) compSet.add(e.competencia.trim());
    _getModalidades(e).forEach(m => { if (m.modalidade) modSet.add(m.modalidade.trim()); });
  });

  const toOpts = (set, labelFn) => [...set].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true})).map(v => ({ value: v, label: labelFn ? labelFn(v) : v }));

  _chkAllOptions.super       = toOpts(superSet, s => s.toUpperCase().startsWith('SUPER') ? s : 'SUPER ' + s);
  _chkAllOptions.municipio   = toOpts(munSet);
  _chkAllOptions.localizacao = toOpts(locSet);
  _chkAllOptions.competencia = toOpts(compSet);
  _chkAllOptions.modalidade  = toOpts(modSet);

  ['super','municipio','competencia','localizacao','modalidade'].forEach(f => {
    _chkRenderList(f, _chkAllOptions[f]);
    _chkUpdateLabel(f);
  });
}

// Aplica filtros multi-seleção
function filtrarEscolas(manterPagina = false) {
  const buscaEl = document.getElementById('escolas-busca');
  const busca = buscaEl ? buscaEl.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'') : '';

  _escolasFiltradas = _escolasCache.filter(e => {
    // --- SUPER (OR dentro do campo)
    if (_chkSelected.super.size > 0) {
      const eSup = (e.super || e.codigoSuper || '').toString().trim();
      if (!_chkSelected.super.has(eSup)) return false;
    }
    // --- MUNICÍPIO
    if (_chkSelected.municipio.size > 0) {
      if (!_chkSelected.municipio.has((e.municipio||'').trim())) return false;
    }
    // --- COMPETÊNCIA
    if (_chkSelected.competencia.size > 0) {
      if (!_chkSelected.competencia.has((e.competencia||'').trim())) return false;
    }
    // --- LOCALIZAÇÃO
    if (_chkSelected.localizacao.size > 0) {
      const eLoc = (e.localidade || e.localizacao || '').trim();
      if (!_chkSelected.localizacao.has(eLoc)) return false;
    }
    // --- MODALIDADE (escola tem pelo menos uma das modalidades selecionadas)
    if (_chkSelected.modalidade.size > 0) {
      const mods = _getModalidades(e).map(m => m.modalidade.trim());
      const hasAny = mods.some(m => _chkSelected.modalidade.has(m));
      if (!hasAny) return false;
    }
    // --- BUSCA TEXTUAL
    if (busca) {
      const mods = _getModalidades(e).map(m => m.modalidade).join(' ');
      const texto = [e.nome, e.municipio, e.super, e.competencia, e.codigoInep, e.diretor, mods]
        .join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if (!texto.includes(busca)) return false;
    }
    return true;
  });

  if (!manterPagina) _escolasPaginaAtual = 1;
  _escolasAtualizarBadges();
  _escolasRenderTabela();
  _escolasRenderPaginacao();
}

// Limpa filtros
function limparFiltrosEscolas() {
  const buscaEl = document.getElementById('escolas-busca');
  if (buscaEl) buscaEl.value = '';
  ['super','municipio','competencia','localizacao','modalidade'].forEach(f => {
    _chkSelected[f].clear();
    _chkRenderList(f, _chkAllOptions[f]);
    _chkUpdateLabel(f);
  });
  _escolasFiltradas = [..._escolasCache];
  _escolasPaginaAtual = 1;
  _escolasAtualizarBadges();
  _escolasRenderTabela();
  _escolasRenderPaginacao();
}

function _escolasAtualizarBadges() {
  const badgeEscolas = document.getElementById('escolas-badge');
  const badgeAlunos  = document.getElementById('escolas-alunos-badge');
  const badgeSalas   = document.getElementById('escolas-salas-badge');

  const totalEscolas = _escolasFiltradas.length;
  const totalAlunos  = _escolasFiltradas.reduce((acc, e) => acc + _calcTotalAlunos(e), 0);
  const totalSalas   = _escolasFiltradas.reduce((acc, e) => acc + (Number(e.salas) || 0), 0);

  if (badgeEscolas) badgeEscolas.textContent = '🏫 ' + totalEscolas.toLocaleString('pt-BR') + ' Escolas';
  if (badgeAlunos)  badgeAlunos.textContent  = '🎓 ' + totalAlunos.toLocaleString('pt-BR') + ' Alunos';
  if (badgeSalas)   badgeSalas.textContent   = '📚 ' + totalSalas.toLocaleString('pt-BR') + ' Salas';
}

// ---- ATUALIZAR UI ----
function _escolasAtualizarUI() {
  const temDados   = _escolasCache.length > 0;
  const filtrosEl  = document.getElementById('escolas-filtros');
  const tableWrap  = document.getElementById('escolas-table-wrap');
  const pagination = document.getElementById('escolas-pagination');
  const emptyEl    = document.getElementById('escolas-empty');

  if (filtrosEl) filtrosEl.style.display  = temDados ? 'flex' : 'none';
  if (tableWrap) tableWrap.style.display  = temDados ? '' : 'none';
  if (pagination) pagination.style.display = temDados ? '' : 'none';
  if (emptyEl) emptyEl.style.display      = temDados ? 'none' : 'block';

  // Trigger update for other pages that depend on _escolasCache
  if (typeof renderContatos === 'function') {
    try { renderContatos(); } catch(e){}
  }


  if (temDados) {
    _escolasAtualizarBadges();
    _escolasRenderTabela();
    _escolasRenderPaginacao();

    try {
      const salvasLocal = JSON.parse(localStorage.getItem('seduc_entidades_cadastradas_local') || '[]');
      const btnSyncTxt = document.getElementById('btn-sync-escolas-txt');
      if (btnSyncTxt) {
        if (salvasLocal.length > 0) {
          btnSyncTxt.textContent = `Sincronizar ${salvasLocal.length} com Google Sheets`;
        } else {
          btnSyncTxt.textContent = `Sincronizar com Planilha Google`;
        }
      }
    } catch(e) {}
  } else {
    const badgeEscolas = document.getElementById('escolas-badge');
    const badgeAlunos  = document.getElementById('escolas-alunos-badge');
    const badgeSalas   = document.getElementById('escolas-salas-badge');
    if (badgeEscolas) badgeEscolas.textContent = '🏫 Escolas';
    if (badgeAlunos)  badgeAlunos.textContent  = '🎓 Alunos';
    if (badgeSalas)   badgeSalas.textContent   = '📚 Salas';
  }
}

function _escolasEsconderTabela() {
  const tableWrap = document.getElementById('escolas-table-wrap');
  const pagination = document.getElementById('escolas-pagination');
  const emptyEl = document.getElementById('escolas-empty');
  if (tableWrap) tableWrap.style.display = 'none';
  if (pagination) pagination.style.display = 'none';
  if (emptyEl) emptyEl.style.display = 'block';
}

// ---- RENDERIZAR TABELA ----
function _escolasRenderTabela() {
  const tbody    = document.getElementById('table-escolas');
  const emptyEl  = document.getElementById('escolas-empty');
  const tableWrap= document.getElementById('escolas-table-wrap');
  const badgeEscolas = document.getElementById('escolas-badge');

  if (_escolasFiltradas.length === 0) {
    if (badgeEscolas) badgeEscolas.textContent = '🏫 Escolas';
    _escolasEsconderTabela();
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (tableWrap) tableWrap.style.display = '';

  const start = (_escolasPaginaAtual - 1) * _escolasItensPorPagina;
  const slice = _escolasFiltradas; // Pagination removed

  tbody.innerHTML = slice.map((e, i) => {
    const gi = start + i;
    const locColor = {
      'Urbana': { bg: 'rgba(6,182,212,0.15)', color: '#22d3ee', border: 'rgba(6,182,212,0.3)' },
      'Rural':  { bg: 'rgba(16,185,129,0.15)', color: '#34d399', border: 'rgba(16,185,129,0.3)' },
      'Indígena': { bg: 'rgba(245,158,11,0.15)', color: '#fbbf24', border: 'rgba(245,158,11,0.3)' },
      'Quilombola': { bg: 'rgba(139,92,246,0.15)', color: '#a78bfa', border: 'rgba(139,92,246,0.3)' }
    };
    const lc = locColor[e.localizacao] || { bg: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)', border: 'rgba(255,255,255,0.1)' };
    const locBadge = e.localizacao
      ? '<span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:' + lc.bg + ';color:' + lc.color + ';border:1px solid ' + lc.border + '">' + e.localizacao + '</span>'
      : '<span style="color:var(--text-muted)">-</span>';

    const tel  = e.telefone  || '-';
    const _eCompT = _normalizarCompetencia(e.codigoSuper);
    const _totalA = _calcTotalAlunos(e);
    const mat  = _totalA > 0 ? _totalA.toLocaleString('pt-BR') : '-';
    const sal  = e.salas > 0 ? e.salas : '-';
    const dir  = e.diretor || '-';
    const inep = e.codigoInep || '-';

    const idKey = e.codigoInep ? e.codigoInep : (e.id || gi);
    return '<tr style="cursor:pointer;" onclick="abrirModalEscola(\'' + idKey + '\')" ondblclick="abrirModalCadastroEntidadePorId(\'' + idKey + '\')" title="Clique para ver detalhes | Duplo clique para editar Cadastro Geral"' +
      ' onmouseover="this.style.background=\'rgba(139,92,246,0.07)\'"' +
      ' onmouseout="this.style.background=\'\'">' +
      '<td>' + _renderCompetenciaBadge(e.competencia) + '</td>' +
      '<td style="font-weight:600;color:var(--text-primary)">' + (e.municipio || '-') + '</td>' +
      '<td style="font-weight:600;color:#f0f4ff;white-space:normal;line-height:1.4;max-width:220px">' + (e.nome || '-') + '</td>' +
      '<td style="font-weight:600;color:var(--text-primary)">' + inep + '</td>' +
      '<td>' + locBadge + '</td>' +
      '<td style="font-size:12px;color:var(--text-secondary)">' + (e.super || '-') + '</td>' +
      '<td style="max-width:160px;vertical-align:middle;padding:6px 10px;">' + _renderModalidadesGrid(e) + '</td>' +
      '<td style="text-align:right;font-weight:700;color:#34d399">' + mat + '</td>' +
      '<td style="font-size:12px;color:var(--text-secondary);max-width:130px;white-space:normal;">' + dir + '</td>' +
      '<td style="font-size:12px">' + tel + '</td>' +
      '<td style="text-align:center;" onclick="event.stopPropagation()">' +
        '<div style="display:flex;gap:6px;justify-content:center;">' +
          '<button type="button" onclick="event.stopPropagation(); imprimirFichaEscolaPorId(\'' + idKey + '\')" title="Imprimir Ficha Cadastral Oficial (PDF A4)" style="background:linear-gradient(135deg,#0284c7,#0369a1);border:1px solid rgba(56,189,248,0.65);border-radius:6px;color:#ffffff;width:32px;height:32px;padding:0;cursor:pointer;font-size:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(2,132,199,0.35);transition:transform 0.1s,opacity 0.2s;"><span style="font-family:sans-serif;font-size:15px;line-height:1;">🖨️</span></button>' +
          '<button type="button" onclick="event.stopPropagation(); abrirEdicaoDiretaEscolaUnica(\'' + idKey + '\')" title="Editar esta Entidade / Escola diretamente (Sem Limite de Prazo)" style="background:linear-gradient(135deg,#10b981,#059669);border:1px solid rgba(52,211,153,0.6);border-radius:6px;color:#ffffff;width:32px;height:32px;padding:0;cursor:pointer;font-size:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(16,185,129,0.35);transition:transform 0.1s,opacity 0.2s;"><span style="font-family:sans-serif;font-size:15px;line-height:1;">✏️</span></button>' +
        '</div>' +
      '</td>' +
      '</tr>';
  }).join('');
}

// Abre o formulário geral de cadastro de entidade preenchido com os dados da entidade selecionada
function abrirModalCadastroEntidadePorId(idKey) {
  const pool = Array.isArray(_escolasCache) && _escolasCache.length > 0 ? _escolasCache : (window._teCache || []);
  const target = String(idKey || '').trim().toLowerCase();
  let escola = pool.find(e => 
    String(e.id || '').trim().toLowerCase() === target ||
    String(e.codigoInep || e.inep || '').trim().toLowerCase() === target ||
    String(e.nome || '').trim().toLowerCase() === target
  );
  if (!escola && typeof _teCadastros !== 'undefined' && Array.isArray(_teCadastros)) {
    escola = _teCadastros.find(e =>
      String(e.id || '').trim().toLowerCase() === target ||
      String(e.inep || e.codigoInep || '').trim().toLowerCase() === target ||
      String(e.nome || '').trim().toLowerCase() === target
    );
  }
  if (!escola) {
    try {
      const locais = JSON.parse(localStorage.getItem('seduc_entidades_cadastradas_local') || '[]');
      escola = locais.find(e =>
        String(e.id || '').trim().toLowerCase() === target ||
        String(e.inep || e.codigoInep || '').trim().toLowerCase() === target ||
        String(e.nome || '').trim().toLowerCase() === target
      );
    } catch(e) {}
  }
  if (typeof abrirModalCadastroEntidade === 'function') {
    abrirModalCadastroEntidade(escola || null);
  } else if (typeof toast === 'function') {
    toast('Modal de cadastro não disponível no momento', 'warning');
  }
}
window.abrirModalCadastroEntidadePorId = abrirModalCadastroEntidadePorId;

// ---- PAGINAÇÃO ----
function _escolasRenderPaginacao() {
  const infoEl = document.getElementById('escolas-pg-info');
  const ctrlEl = document.getElementById('escolas-pg-controls');
  const pagEl  = document.getElementById('escolas-pagination');
  if (!infoEl || !ctrlEl) return;

  const total  = _escolasFiltradas.length;
  const totPag = Math.max(1, Math.ceil(total / _escolasItensPorPagina));
  const start  = (_escolasPaginaAtual - 1) * _escolasItensPorPagina + 1;
  const end    = Math.min(_escolasPaginaAtual * _escolasItensPorPagina, total);

  if (pagEl) pagEl.style.display = total > 0 ? '' : 'none';
  infoEl.textContent = total > 0
    ? 'Mostrando ' + start + '-' + end + ' de ' + total.toLocaleString('pt-BR') + ' escolas'
    : 'Nenhuma escola';

  const range = [];
  if (totPag <= 7) {
    for (let p = 1; p <= totPag; p++) range.push(p);
  } else if (_escolasPaginaAtual <= 4) {
    for (let p = 1; p <= 5; p++) range.push(p);
    range.push('...'); range.push(totPag);
  } else if (_escolasPaginaAtual >= totPag - 3) {
    range.push(1); range.push('...');
    for (let p = totPag - 4; p <= totPag; p++) range.push(p);
  } else {
    range.push(1); range.push('...');
    for (let p = _escolasPaginaAtual - 1; p <= _escolasPaginaAtual + 1; p++) range.push(p);
    range.push('...'); range.push(totPag);
  }

  let btns = '<button class="page-btn" ' + (_escolasPaginaAtual === 1 ? 'disabled' : '') + ' onclick="navegarEscolas(' + (_escolasPaginaAtual - 1) + ')">◀</button>';
  range.forEach(p => {
    if (p === '...') btns += '<span style="padding:0 6px;color:var(--text-muted)">-</span>';
    else btns += '<button class="page-btn ' + (p === _escolasPaginaAtual ? 'active' : '') + '" onclick="navegarEscolas(' + p + ')">' + p + '</button>';
  });
  btns += '<button class="page-btn" ' + (_escolasPaginaAtual === totPag ? 'disabled' : '') + ' onclick="navegarEscolas(' + (_escolasPaginaAtual + 1) + ')">▶</button>';
  ctrlEl.innerHTML = btns;
}

function abrirModalEscola(identifier) {
  let escola = null;
  if (typeof identifier === 'number') {
    escola = _escolasFiltradas[identifier];
  } else if (typeof identifier === 'object' && identifier !== null) {
    escola = identifier;
  } else {
    const target = String(identifier || '').trim().toLowerCase();
    escola = _escolasFiltradas.find(e => 
      String(e.id || '').trim().toLowerCase() === target ||
      String(e.codigoInep || e.inep || '').trim().toLowerCase() === target ||
      String(e.nome || '').trim().toLowerCase() === target
    );
    if (!escola) {
      escola = _escolasCache.find(e => 
        String(e.id || '').trim().toLowerCase() === target ||
        String(e.codigoInep || e.inep || '').trim().toLowerCase() === target ||
        String(e.nome || '').trim().toLowerCase() === target
      );
    }
  }
  if (!escola) return;
  _preencherFormEscola(escola);
}

function abrirModalEscolaById(id) {
  let escola = _escolasCache.find(e => e.id === id);
  if (!escola && typeof _mapaCacheEscolas !== 'undefined' && Array.isArray(_mapaCacheEscolas)) {
    escola = _mapaCacheEscolas.find(e => e.id === id);
  }
  if (!escola) {
    toast('Escola não encontrada para edição', 'error');
    return;
  }
  _preencherFormEscola(escola);
}

function _preencherFormEscola(escola) {
  const overlay = document.getElementById('modal-form-escola');
  if (!overlay) return;

  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
  set('form-escola-id', escola.id);
  set('form-escola-nome', escola.nome);
  set('form-escola-municipio', escola.municipio);
  set('form-escola-localizacao', escola.localizacao);
  set('form-escola-inep', escola.codigoInep);
  set('form-escola-codigoSuper', _normalizarCompetencia(escola.codigoSuper) || escola.codigoSuper);
  set('form-escola-super', escola.super);
  set('form-escola-endereco', escola.endereco);
  set('form-escola-complemento', escola.complemento);
  set('form-escola-bairro', escola.bairro);
  set('form-escola-cep', escola.cep);
  set('form-escola-telefone', escola.telefone);
  set('form-escola-matriculas', escola.totalMatricula > 0 ? escola.totalMatricula : '');
  set('form-escola-salas', escola.salas > 0 ? escola.salas : '');
  set('form-escola-diretor', escola.diretor);
  set('form-escola-contatoDiretor', escola.contatoDiretor || escola.telefone);
  set('form-escola-secretario', escola.secretario || '');
  set('form-escola-contatoSecretario', escola.contatoSecretario || '');
  set('form-escola-email', escola.email || '');
  set('form-escola-redesSociais', escola.redesSociais || escola.instagram || escola.facebook || '');

  // Modalidades grid (modal form)
  if (typeof _renderFormModalidadesGrid === 'function') {
    _renderFormModalidadesGrid('modal-form-escola-modalidades', _getModalidades(escola));
    var _smModal = document.getElementById('secao-modalidades-modal');
    if (_smModal) _smModal.style.display = _normalizarCompetencia(escola.codigoSuper) === 'Municipal' ? 'block' : 'none';
    var _scModal = document.getElementById('form-escola-codigoSuper');
    if (_scModal && !_scModal._modL) { _scModal._modL=true; _scModal.addEventListener('change',function(){ var sm=document.getElementById('secao-modalidades-modal'); if(sm) sm.style.display=_normalizarCompetencia(this.value)==='Municipal'?'block':'none'; }); }
  }

  const titulo = document.getElementById('form-escola-titulo');
  if (titulo) titulo.innerHTML = '✏️ Editar Dados da Escola';
  
  const sub = document.getElementById('form-escola-subtitulo');
  if (sub) sub.textContent = (escola.nome || 'Escola') + (escola.municipio ? ' - ' + escola.municipio : '');

  const btn = document.getElementById('btn-salvar-escola');
  if (btn) btn.textContent = '💾 Salvar Alterações';

  overlay.style.display = 'flex';
}

function fecharModalEscola() {
  const overlay = document.getElementById('modal-escola-overlay') || document.getElementById('modal-form-escola');
  if (overlay) overlay.style.display = 'none';
}

function fecharModalFormEscola() {
  const overlay = document.getElementById('modal-form-escola');
  if (overlay) overlay.style.display = 'none';
}

// ---- SALVAR / EXCLUIR (via API) ----
async function salvarEscola(evt) {
  evt.preventDefault();
  const id = (document.getElementById('form-escola-id') || {}).value || '';
  const method = id ? 'PUT' : 'POST';
  const base = 'https://seduc-backend.onrender.com';
  const url = base + (id ? '/api/escolas/' + id : '/api/escolas');

  const g = (sel) => { const el = document.getElementById(sel); return el ? el.value.trim() : ''; };
  // Coletar modalidades do grid
  var _modsEls = document.querySelectorAll('#modal-form-escola-modalidades .mod-row');
  var _modalidades = [];
  _modsEls.forEach(function(row) {
    var mod=(row.querySelector('.mod-nome')||{}).value; var al=(row.querySelector('.mod-alunos')||{}).value;
    if(mod&&mod.trim()) _modalidades.push({modalidade:mod.trim(),alunos:Number(al)||0});
  });
  var _totalCalc = _modalidades.length>0
    ? _modalidades.reduce(function(s,m){return s+m.alunos;},0)
    : Number(g('form-escola-matriculas'))||0;

  const data = {
    nome:              g('form-escola-nome'),
    municipio:         g('form-escola-municipio'),
    localizacao:       g('form-escola-localizacao'),
    codigoInep:        g('form-escola-inep'),
    codigoSuper:       _normalizarCompetencia(g('form-escola-codigoSuper')) || g('form-escola-codigoSuper'),
    super:             g('form-escola-super'),
    endereco:          g('form-escola-endereco'),
    complemento:       g('form-escola-complemento'),
    bairro:            g('form-escola-bairro'),
    cep:               g('form-escola-cep'),
    telefone:          g('form-escola-telefone'),
    totalMatricula:    _totalCalc,
    salas:             g('form-escola-salas'),
    diretor:           g('form-escola-diretor'),
    contatoDiretor:    g('form-escola-contatoDiretor') || g('form-escola-telefone'),
    secretario:        g('form-escola-secretario'),
    contatoSecretario: g('form-escola-contatoSecretario'),
    email:             g('form-escola-email'),
    redesSociais:      g('form-escola-redesSociais'),
    modalidades:       _modalidades.length>0 ? JSON.stringify(_modalidades) : '',
    usuarioEditor:     (typeof obterUsuarioLogadoSistema === 'function') ? obterUsuarioLogadoSistema() : ''
  };

  const btn = document.getElementById('btn-salvar-escola');
  if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }

  const token = (typeof getSessionToken === 'function') ? getSessionToken() : (sessionStorage.getItem('sap_session_token') || localStorage.getItem('sap_session_token') || 'active_dev_token');
  const headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (token || 'active_dev_token') };

  try {
    const res = await fetch(url, { method, headers, body: JSON.stringify(data) });
    if (!res.ok) { const e = await res.json(); throw new Error(e.erro || 'Erro ao salvar'); }
    toast('Escola salva com sucesso!', 'success');
    fecharModalFormEscola();
    
    // Atualiza caches e recarrega dados
    _escolasCache = [];
    carregarEscolasAPI(true);
    if (typeof carregarMapaEscolasAPI === 'function') {
      carregarMapaEscolasAPI();
    }
  } catch (err) {
    console.error(err);
    toast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '💾 Salvar Alterações'; }
  }
}

async function excluirEscola(id) {
  if (!confirm('Tem certeza que deseja excluir esta escola? Esta ação não pode ser desfeita.')) return;
  const base = 'https://seduc-backend.onrender.com';
  const token = (typeof getSessionToken === 'function') ? getSessionToken() : (sessionStorage.getItem('sap_session_token') || localStorage.getItem('sap_session_token') || 'active_dev_token');
  const headers = token ? { 'Authorization': 'Bearer ' + token } : {};
  try {
    const res = await fetch(base + '/api/escolas/' + id, { method: 'DELETE', headers });
    if (!res.ok) { const e = await res.json(); throw new Error(e.erro || 'Erro ao excluir'); }
    toast('Escola excluída com sucesso!', 'success');
    _escolasCache = [];
    carregarEscolasAPI(true);
  } catch (err) {
    console.error(err);
    toast(err.message, 'error');
  }
}

// ---- EXPOR GLOBALMENTE ----
window.iniciarPaginaEscolas      = iniciarPaginaEscolas;
window.recarregarEscolas         = recarregarEscolas;
window.filtrarEscolas            = filtrarEscolas;
window.limparFiltrosEscolas      = limparFiltrosEscolas;
window.navegarEscolas            = navegarEscolas;
window.abrirModalEscola          = abrirModalEscola;
window.fecharModalEscola         = fecharModalEscola;
window.abrirModalFormEscola      = novaEscolaForm;
window.abrirModalEditarEscola    = abrirModalEscola;
window.abrirFormEscolaById = abrirFormEscolaById;
window.fecharModalFormEscola     = fecharModalFormEscola;
window.salvarEscola              = salvarEscola;
window.abrirProcessoFormEscola = function(n, m) { if (typeof abrirModalNovoProcesso === 'function') abrirModalNovoProcesso(); else if (typeof novoProcesso === 'function') novoProcesso(); };
window.excluirEscola             = excluirEscola;

window.abrirModalEditarEscolaById = abrirFormEscolaById;


function abrirFormEscolaByInepOrId(identifier) {
  if (!identifier) return;
  const targetStr = String(identifier).trim().toLowerCase();
  
  const pool = [
    ...(Array.isArray(_escolasCache) ? _escolasCache : []),
    ...(typeof _mapaCacheEscolas !== 'undefined' && Array.isArray(_mapaCacheEscolas) ? _mapaCacheEscolas : []),
    ...(typeof _mapaEscolasFiltradas !== 'undefined' && Array.isArray(_mapaEscolasFiltradas) ? _mapaEscolasFiltradas : [])
  ];

  let escola = pool.find(e => e && (
    String(e.id || '').trim().toLowerCase() === targetStr ||
    String(e.codigoInep || '').trim().toLowerCase() === targetStr
  ));

  if (!escola) {
    escola = pool.find(e => e && e.nome && e.nome.toLowerCase().trim() === targetStr);
  }

  if (!escola) {
    escola = pool.find(e => e && e.nome && e.nome.toLowerCase().includes(targetStr));
  }

  if (!escola) {
    if (typeof toast === 'function') toast('Escola não encontrada para edição', 'error');
    return;
  }

  // Garantir que _escolasCache contenha os dados se estava vazio
  if ((!_escolasCache || _escolasCache.length === 0) && pool.length > 0) {
    _escolasCache = [...pool];
  }

  _preencherFormEscolaPage(escola);
}
window.abrirFormEscolaByInepOrId = abrirFormEscolaByInepOrId;
window.abrirModalEditarEscolaById = abrirFormEscolaByInepOrId;

function imprimirRelatorioEscolas() {
  try {
    const pool = (typeof _escolasFiltradas !== 'undefined' && _escolasFiltradas.length > 0)
      ? _escolasFiltradas
      : (typeof _escolasCache !== 'undefined' ? _escolasCache : []);

    if (!pool || pool.length === 0) {
      alert('Nenhuma escola encontrada para gerar o relatório.');
      return;
    }

    const dt = new Date();
    const today = dt.toLocaleDateString('pt-BR') + ', ' + dt.toLocaleTimeString('pt-BR');

    let tMat = 0, tSal = 0;
    pool.forEach(e => {
      tMat += typeof _calcTotalAlunos === 'function' ? _calcTotalAlunos(e) : (Number(e.alunos) || 0);
      tSal += Number(e.salas) || 0;
    });

    let h = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="utf-8">
        <title>Relatório - Escolas (SEDUC/RO)</title>
        <style>
          @media print {
            @page { size: A4 landscape !important; margin: 10mm !important; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .no-print { display: none !important; }
          }
          body {
            font-family: Arial, sans-serif;
            font-size: 8.5pt;
            color: #0f172a;
            background: #fff;
            margin: 0;
            padding: 10mm;
          }
          .official-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            border-bottom: 2px solid #0284c7;
            padding-bottom: 6px;
            margin-bottom: 10px;
            width: 100%;
          }
          .official-header .titles {
            text-align: left;
            line-height: 1.25;
          }
          .official-header .titles .line-1 {
            font-size: 10px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            letter-spacing: 0.4px;
          }
          .official-header .titles .line-2 {
            font-size: 10px;
            font-weight: 700;
            color: #0284c7;
            text-transform: uppercase;
          }
          .official-header .titles .line-3 {
            font-size: 10px;
            font-weight: 700;
            color: #334155;
            text-transform: uppercase;
          }
          
          .badges-row {
            display: flex;
            gap: 12px;
            margin-bottom: 10px;
            font-size: 8.5pt;
            font-weight: 700;
          }
          .badge {
            padding: 4px 10px;
            border-radius: 6px;
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            color: #1e40af;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
            page-break-inside: auto;
          }
          tr {
            page-break-inside: avoid;
            page-break-after: auto;
          }
          th {
            background-color: #1e3a8a !important;
            color: #ffffff !important;
            font-weight: 700;
            font-size: 8pt;
            text-transform: uppercase;
            padding: 5px 6px;
            border: 1px solid #93c5fd !important;
            text-align: left;
          }
          td {
            border: 1px solid #cbd5e1;
            padding: 4px 6px;
            vertical-align: middle;
            color: #0f172a;
          }
          tr:nth-child(even) { background-color: #f8fafc; }
          .num { text-align: center; font-weight: bold; width: 30px; }
          .center { text-align: center; }
          .right { text-align: right; }
          .tag-comp { padding: 2px 6px; border-radius: 4px; font-size: 8pt; font-weight: 700; display: inline-block; }
          .comp-est { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
          .comp-mun { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
          .official-footer {
            margin-top: 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 8pt;
            color: #475569;
            border-top: 1px solid #cbd5e1;
            padding-top: 6px;
            width: 100%;
          }
          .official-footer .f-left {
            flex: 1;
            text-align: left;
            font-weight: 700;
            color: #0f172a;
          }
          .official-footer .f-center {
            flex: 1;
            text-align: center;
            font-weight: 600;
            color: #64748b;
          }
          .official-footer .f-right {
            flex: 1;
            text-align: right;
            font-weight: 500;
            color: #64748b;
          }
          .btn-print-action {
            position: fixed;
            top: 12px;
            right: 12px;
            background: #0284c7;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: bold;
            font-size: 10pt;
            cursor: pointer;
            box-shadow: 0 4px 10px rgba(0,0,0,0.15);
            display: flex;
            align-items: center;
            gap: 6px;
            z-index: 9999;
          }
        </style>
      </head>
      <body>
        <button class="btn-print-action no-print" onclick="window.print()">🖨️ Imprimir Relatório</button>

        <div class="official-header">
          <div class="titles">
            <div class="line-1">GOVERNO DO ESTADO DE RONDÔNIA</div>
            <div class="line-2">SEDUC - SECRETARIA DE ESTADO DA EDUCAÇÃO</div>
            <div class="line-3">CAM - COORDENADORIA DE ARTICULAÇÃO COM OS MUNICÍPIOS</div>
          </div>
          
        </div>

        <div style="font-size:11px; font-weight:700; color:#1e3a8a; text-transform:uppercase; margin-bottom:6px;">
          Relatório Sintético: Levantamento Geral de Escolas de Rondônia
        </div>

        <div class="badges-row">
          <span class="badge">🏫 Escolas: ${pool.length.toLocaleString('pt-BR')}</span>
          <span class="badge">🎓 Alunos: ${tMat.toLocaleString('pt-BR')}</span>
          <span class="badge">📚 Salas: ${tSal.toLocaleString('pt-BR')}</span>
        </div>

        <table>
          <thead>
            <tr>
              <th class="num">Nº</th>
              <th class="center" style="width:75px;">Competência</th>
              <th>Município</th>
              <th>Nome da Escola</th>
              <th class="center" style="width:65px;">INEP</th>
              <th class="center" style="width:75px;">Localização</th>
              <th>SUPER</th>
              <th>Modalidades</th>
              <th class="right" style="width:60px;">Alunos</th>
              <th class="center" style="width:50px;">Salas</th>
              <th>Diretor(a)</th>
              <th>Telefone</th>
            </tr>
          </thead>
          <tbody>
            ${pool.map((e, idx) => {
              const comp = (e.competencia || 'Estadual').toLowerCase();
              const compTag = comp.includes('est')
                ? '<span class="tag-comp comp-est">Estadual</span>'
                : '<span class="tag-comp comp-mun">Municipal</span>';
              const alu = typeof _calcTotalAlunos === 'function' ? _calcTotalAlunos(e) : (Number(e.alunos) || 0);

              return `
                <tr>
                  <td class="num">${idx + 1}</td>
                  <td class="center">${compTag}</td>
                  <td>${e.municipio || '-'}</td>
                  <td><strong>${e.nome || '-'}</strong></td>
                  <td class="center">${e.inep || '-'}</td>
                  <td class="center">${e.localizacao || '-'}</td>
                  <td>${e.super || '-'}</td>
                  <td>${e.modalidades || '-'}</td>
                  <td class="right">${alu.toLocaleString('pt-BR')}</td>
                  <td class="center">${e.salas || '-'}</td>
                  <td>${e.diretor || '-'}</td>
                  <td>${e.tel || '-'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div class="official-footer">
          <div class="f-left">GDSM - GERÊNCIA DE DIAGNÓSTICO SITUACIONAL DOS MUNICÍPIOS</div>
          <div class="f-center">Página 1 de 1</div>
          <div class="f-right">Documento gerado eletronicamente em ${today}</div>
        </div>

        <script>
          window.addEventListener('load', () => {
            setTimeout(() => { window.print(); }, 400);
          });
        </script>
      </body>
      </html>
    `;

    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('O bloqueador de pop-ups impediu a abertura da janela de impressão. Por favor, permita pop-ups para este site.');
      return;
    }

    printWin.document.write(h);
    printWin.document.close();

  } catch (err) {
    console.error('Erro ao gerar relatório de escolas:', err);
    alert('Erro ao gerar relatório: ' + err.message);
  }
}
window.imprimirRelatorioEscolas = imprimirRelatorioEscolas;






function imprimirFichaEscolaPorId(idKey) {
  const pool = Array.isArray(_escolasCache) && _escolasCache.length > 0 ? _escolasCache : (window._teCache || []);
  const target = String(idKey || '').trim().toLowerCase();
  const escola = pool.find(e =>
    String(e.id || '').trim().toLowerCase() === target ||
    String(e.codigoInep || e.inep || '').trim().toLowerCase() === target ||
    String(e.nome || '').trim().toLowerCase() === target
  );
  if (!escola) {
    if (typeof toast === 'function') toast('Escola não localizada para impressão.', 'error');
    return;
  }
  if (typeof window.imprimirRelatorioRegistroAtual === 'function') {
    window.imprimirRelatorioRegistroAtual(escola);
  } else {
    if (typeof toast === 'function') toast('Módulo de impressão indisponível. Recarregue a página.', 'error');
  }
}
window.imprimirFichaEscolaPorId = imprimirFichaEscolaPorId;


function abrirEdicaoDiretaEscolaUnica(idKey) {
  const pool = Array.isArray(_escolasCache) && _escolasCache.length > 0 ? _escolasCache : (window._teCache || []);
  const target = String(idKey || '').trim().toLowerCase();
  const escola = pool.find(e =>
    String(e.id || '').trim().toLowerCase() === target ||
    String(e.codigoInep || e.inep || '').trim().toLowerCase() === target ||
    String(e.nome || '').trim().toLowerCase() === target
  );
  if (!escola) {
    if (typeof toast === 'function') toast('Escola não localizada para edição.', 'error');
    return;
  }
  const editor = (typeof obterUsuarioLogadoSistema === 'function') ? obterUsuarioLogadoSistema() : '';
  const editorSimples = (typeof obterNomeSimplesUsuarioSistema === 'function') ? obterNomeSimplesUsuarioSistema() : '';
  const escolaKey = String(escola.codigoInep || escola.inep || escola.nome || '').trim();
  const params = new URLSearchParams({
    modo: 'direto',
    single: '1',
    mun: escola.municipio || 'Todos',
    cat: escola.categoria || 'Conselho Escolar',
    comp: escola.competencia || 'Municipal',
    sup: escola.super || 'Todos',
    escola: escolaKey
  });
  if (editor) params.set('editor', editor);
  if (editorSimples) params.set('editorSimples', editorSimples);
  window.open('cadastro.html?' + params.toString(), '_blank');
}
window.abrirEdicaoDiretaEscolaUnica = abrirEdicaoDiretaEscolaUnica;

function abrirCadastroNovaEntidade() {
  const editor = (typeof obterUsuarioLogadoSistema === 'function') ? obterUsuarioLogadoSistema() : '';
  const editorSimples = (typeof obterNomeSimplesUsuarioSistema === 'function') ? obterNomeSimplesUsuarioSistema() : '';
  const params = new URLSearchParams({
    modo: 'direto',
    nova: '1',
    mun: 'Todos',
    cat: 'Todos',
    comp: 'Todos',
    sup: 'Todos'
  });
  if (editor) params.set('editor', editor);
  if (editorSimples) params.set('editorSimples', editorSimples);
  window.open('cadastro.html?' + params.toString(), '_blank');
}
window.abrirCadastroNovaEntidade = abrirCadastroNovaEntidade;
