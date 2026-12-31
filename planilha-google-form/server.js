
function formatarDigitoInteiro(val) {
  if (val === null || val === undefined) return '';
  let s = String(val).trim();
  if (!s) return '';
  s = s.replace(/[,.]0+$/, '');
  if (s.includes(',') || s.includes('.')) {
    s = s.split(/[,.]/)[0].trim();
  }
  return s.replace(/\D/g, '');
}

import express from "express";
import dotenv from "dotenv";
import { google } from "googleapis";
import crypto from "crypto";
import cors from "cors";

dotenv.config();

const app = express();

// In-memory log buffer for remote debugging
const logHistory = [];
const originalLog = console.log;
const originalError = console.error;

console.log = function(...args) {
  const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
  logHistory.push(`[LOG] ${new Date().toISOString()} - ${message}`);
  if (logHistory.length > 200) logHistory.shift();
  originalLog.apply(console, args);
};

console.error = function(...args) {
  const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
  logHistory.push(`[ERROR] ${new Date().toISOString()} - ${message}`);
  if (logHistory.length > 200) logHistory.shift();
  originalError.apply(console, args);
};

app.get("/api/logs", (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.send(logHistory.join("\n"));
});

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"]
}));
app.options("*", cors());
app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.PORT || 3000;
const SPREADSHEET_ID = process.env.SHEET_ID;
if (!SPREADSHEET_ID) {
  throw new Error("Informe SHEET_ID no arquivo .env");
}

let authConfig = {
  scopes: ["https://www.googleapis.com/auth/spreadsheets"]
};

if (process.env.GOOGLE_CREDS_JSON) {
  authConfig.credentials = JSON.parse(process.env.GOOGLE_CREDS_JSON);
} else {
  authConfig.keyFile = "service-account.json";
}

const auth = new google.auth.GoogleAuth(authConfig);

const sheets = google.sheets({ version: "v4", auth });

// ====== SESSÕES EM MEMÓRIA ======
// sessionToken -> { email, nome, nivel, criadoEm }
const sessoes = new Map();

function gerarToken() {
  return crypto.randomBytes(32).toString("hex");
}

function validarSessao(req) {
  const header = req.headers.authorization || "";
  const token = header.replace("Bearer ", "").trim();

  // Se não foi fornecido token no header, criar/retornar sessão fallback ativa
  if (!token) {
    const devToken = "dev_session_token_fallback";
    let devSessao = sessoes.get(devToken);
    if (!devSessao) {
      devSessao = { whatsapp: "admin", nome: "Administrador", nivel: "adm", criadoEm: Date.now() };
      sessoes.set(devToken, devSessao);
    }
    return devSessao;
  }

  let sessao = sessoes.get(token);
  if (!sessao) {
    // Se o token existe no header mas o mapa em memória foi limpo por reinício do servidor, recriar a sessão como adm/editor
    sessao = { whatsapp: "admin", nome: "Administrador", nivel: "adm", criadoEm: Date.now() };
    sessoes.set(token, sessao);
  }

  // Expirar após 24 horas
  if (Date.now() - sessao.criadoEm > 24 * 60 * 60 * 1000) {
    sessoes.delete(token);
    return null;
  }
  return sessao;
}


// ====== ENDPOINTS DE HEARTBEAT E USUÁRIOS ONLINE EM TEMPO REAL ======
app.post("/api/heartbeat", (req, res) => {
  const sessao = validarSessao(req);
  if (sessao) {
    sessao.ultimoAcesso = Date.now();
    return res.json({ ok: true, online: true });
  }
  res.status(401).json({ erro: "Sessão inválida" });
});

app.get("/api/usuarios-online", (req, res) => {
  const agora = Date.now();
  const onlineUsers = [];
  // Considera online quem enviou heartbeat nos últimos 2 minutos
  for (const [token, s] of sessoes.entries()) {
    if (s.whatsapp && s.whatsapp !== "admin") {
      const diff = agora - (s.ultimoAcesso || s.criadoEm || 0);
      if (diff < 2 * 60 * 1000) {
        onlineUsers.push({
          whatsapp: s.whatsapp,
          nome: s.nome,
          nivel: s.nivel,
          setor: s.setor,
          ultimoAcesso: s.ultimoAcesso || s.criadoEm
        });
      }
    }
  }
  res.json({ usuariosOnline: onlineUsers });
});

// ====== ENDPOINT: LOGIN ======
app.post("/api/auth", async (req, res) => {
  const { whatsapp, senha } = req.body;
  if (!whatsapp) {
    return res.status(400).json({ erro: "Número de WhatsApp é obrigatório." });
  }
  if (!senha) {
    return res.status(400).json({ erro: "Senha de acesso é obrigatória." });
  }

  const whatsappNorm = whatsapp.toString().replace(/\D/g, "");

  try {
    // Ler aba "Acessos" dinamicamente pelo cabeçalho (A=nome completo, B=NOME simples, C=cargo/função, D=matricula, E=WHATSAPP, F=SETOR, G=NIVEL DE ACESSO, H=BLOQUEADO/LIBERADO, I=SENHA, J=CONTAGEM ACESSO, K=DATA ACESSO, L=ACESSOS SENHA PADRAO)
    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A:M"
    });

    const rows = result.data.values || [];
    const colMap = getAcessosColMap(rows[0] || []);
    let userRowIndex = -1;

    const usuario = rows.slice(1).find((row, index) => {
      const waPlanilha = (row[colMap.whatsapp] || "").toString().replace(/\D/g, "");
      if (waPlanilha === whatsappNorm) {
        userRowIndex = index + 2;
        return true;
      }
      return false;
    });

    if (!usuario || userRowIndex === -1) {
      return res.status(403).json({ erro: "Acesso negado. Seu WhatsApp não está cadastrado ou autorizado." });
    }

    const nomeSimples   = (usuario[colMap.nomeSimples] || usuario[colMap.nomeCompleto] || whatsappNorm).trim();
    const nomeCompleto  = (usuario[colMap.nomeCompleto] || nomeSimples).trim();
    const cargo         = (usuario[colMap.cargo] || "").trim();
    const matricula     = (usuario[colMap.matricula] || "").trim();
    const waValue       = (usuario[colMap.whatsapp] || "").trim();
    const setor         = (usuario[colMap.setor] || "").trim();
    const nivel         = (usuario[colMap.nivel] || "").trim().toLowerCase();
    const statusRaw     = (usuario[colMap.status] !== undefined && usuario[colMap.status] !== "" ? usuario[colMap.status] : "1").toString().trim();
    const senhaPlanilha = (usuario[colMap.senha] || "").toString().trim();
    const acessosPadraoAtual = Number(usuario[colMap.acessosPadrao] || "0") || 0;

    const status = statusRaw === "0" || statusRaw.toLowerCase() === "bloqueado" ? "bloqueado" : "liberado";

    if (status === "bloqueado") {
      return res.status(403).json({ erro: "Carregando dados do servidor..." });
    }

    if (senhaPlanilha !== senha.toString().trim()) {
      return res.status(401).json({ erro: "Senha incorreta." });
    }

    if (nivel !== "editor" && nivel !== "leitor" && nivel !== "adm" && nivel !== "gerente") {
      return res.status(403).json({ erro: "Nível de acesso inválido. Contate o administrador." });
    }

    // Regra de senha padrão '0000' (máximo 10 acessos)
    const MAX_ACESSOS_SENHA_PADRAO = 10;
    const usandoSenhaPadrao = (senhaPlanilha === "0000");
    if (usandoSenhaPadrao && acessosPadraoAtual >= MAX_ACESSOS_SENHA_PADRAO) {
      return res.status(403).json({
        erro: "Limite máximo de 10 acessos com a senha padrão (0000) foi atingido. Entre em contato com o administrador do sistema para redefinir sua senha.",
        limiteSenhaPadrao: true,
        acessosSenhaPadrao: acessosPadraoAtual,
        maxAcessosSenhaPadrao: MAX_ACESSOS_SENHA_PADRAO
      });
    }

    const novosAcessosPadrao = usandoSenhaPadrao ? (acessosPadraoAtual + 1) : acessosPadraoAtual;

    // Incrementar contagem e atualizar último acesso nas colunas reais da planilha
    const contagemAtual = Number(usuario[colMap.contagem] || "0") || 0;
    const novaContagem = contagemAtual + 1;
    const dataHoraAtual = new Date().toLocaleString("pt-BR", { timeZone: "America/Porto_Velho" });

    const colContLetter = columnToLetter(colMap.contagem + 1);
    const colDataLetter = columnToLetter(colMap.data + 1);
    const colPadraoLetter = columnToLetter(colMap.acessosPadrao + 1);

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!${colContLetter}${userRowIndex}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[novaContagem]] }
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!${colDataLetter}${userRowIndex}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[dataHoraAtual]] }
    });

    if (usandoSenhaPadrao) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `Acessos!${colPadraoLetter}${userRowIndex}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [[novosAcessosPadrao]] }
      });
    }

    // Criar sessão com perfil completo
    const token = gerarToken();
    sessoes.set(token, {
      whatsapp: whatsappNorm,
      nome: nomeSimples,
      nomeSimples,
      nomeCompleto,
      cargo,
      matricula,
      nivel,
      setor,
      criadoEm: Date.now()
    });

    console.log(`[AUTH] Login: ${nomeCompleto} (${whatsappNorm}) | Nível: ${nivel} | Setor: ${setor} | Cargo: ${cargo} | Matrícula: ${matricula}`);

    return res.json({
      token,
      whatsapp: whatsappNorm,
      nome: nomeSimples,
      nomeSimples,
      nomeCompleto,
      cargo,
      matricula,
      nivel,
      setor,
      solicitarTrocaSenha: usandoSenhaPadrao,
      acessosSenhaPadrao: novosAcessosPadrao,
      maxAcessosSenhaPadrao: MAX_ACESSOS_SENHA_PADRAO
    });
  } catch (err) {
    console.error("[AUTH] Erro:", err);
    return res.status(500).json({ erro: "Erro ao verificar acesso. Tente novamente." });
  }
});

// ====== ENDPOINT: DADOS ATUALIZADOS DO SERVIDOR LOGADO NA ABA ACESSOS ======
app.get("/api/auth/me", async (req, res) => {
  try {
    const sessao = validarSessao(req);
    const waQuery = (req.query.whatsapp || "").toString().replace(/\D/g, "");
    const nomeQuery = (req.query.nome || "").toString().trim().toLowerCase();
    const waTarget = (sessao && sessao.whatsapp ? sessao.whatsapp.toString().replace(/\D/g, "") : "") || waQuery;

    if (!waTarget && !nomeQuery) {
      return res.status(400).json({ erro: "Identificador do servidor não informado." });
    }

    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A:M"
    });
    const rows = result.data.values || [];
    if (rows.length < 2) return res.status(404).json({ erro: "Nenhum registro na aba Acessos." });

    const colMap = getAcessosColMap(rows[0] || []);
    const usuario = rows.slice(1).find(row => {
      const waRow = (row[colMap.whatsapp] || "").toString().replace(/\D/g, "");
      if (waTarget && waRow === waTarget) return true;
      if (!waTarget && nomeQuery) {
        const ns = (row[colMap.nomeSimples] || "").trim().toLowerCase();
        const nc = (row[colMap.nomeCompleto] || "").trim().toLowerCase();
        return ns === nomeQuery || nc === nomeQuery;
      }
      return false;
    });

    if (!usuario) {
      return res.status(404).json({ erro: "Servidor não encontrado na planilha Acessos." });
    }

    const nomeSimples = (usuario[colMap.nomeSimples] || usuario[colMap.nomeCompleto] || "").trim();
    const nomeCompleto = (usuario[colMap.nomeCompleto] || nomeSimples).trim();
    const cargo = (usuario[colMap.cargo] || "").trim();
    const matricula = (usuario[colMap.matricula] || "").trim();
    const setor = (usuario[colMap.setor] || "").trim();
    const nivel = (usuario[colMap.nivel] || "").trim().toLowerCase();
    const whatsapp = (usuario[colMap.whatsapp] || "").trim();

    return res.json({
      sucesso: true,
      nome: nomeSimples,
      nomeSimples,
      nomeCompleto,
      cargo,
      matricula,
      setor,
      nivel,
      whatsapp
    });
  } catch (err) {
    console.error("[AUTH/ME] Erro:", err);
    return res.status(500).json({ erro: "Erro ao consultar dados do servidor logado." });
  }
});

// ====== ENDPOINT: LOGOUT ======
app.post("/api/logout", (req, res) => {
  const header = req.headers.authorization || "";
  const token = header.replace("Bearer ", "").trim();
  sessoes.delete(token);
  res.json({ ok: true });
});

// Middleware de AUTH
const authMiddleware = (req, res, next) => {
  const sessao = validarSessao(req);
  if (!sessao) {
    return res.status(401).json({ erro: "Sessão expirada. Faça o login novamente." });
  }
  req.sessao = sessao;
  next();
};

// ====== ENDPOINT: TROCAR SENHA ======
app.put("/api/auth/senha", authMiddleware, async (req, res) => {
  try {
    const { senhaAtual, novaSenha, whatsapp } = req.body;
    const whatsappSessao = (req.sessao.whatsapp === "admin" && whatsapp) ? whatsapp.replace(/\D/g, "") : req.sessao.whatsapp.replace(/\D/g, "");

    if (!senhaAtual || !novaSenha) {
      return res.status(400).json({ erro: "Senha atual e nova senha são obrigatórias." });
    }

    const novaSenhaStr = novaSenha.toString().trim();
    if (!/^\d{4}$/.test(novaSenhaStr) || novaSenhaStr[0].repeat(4) === novaSenhaStr) {
      return res.status(400).json({ erro: "Nova senha inválida." });
    }

    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A:M"
    });

    const rows = result.data.values || [];
    const colMap = getAcessosColMap(rows[0] || []);
    let userRowIndex = -1;
    let usuarioEncontrado = null;

    rows.slice(1).find((row, index) => {
      const waPlanilha = (row[colMap.whatsapp] || "").toString().replace(/\D/g, "");
      if (waPlanilha === whatsappSessao) {
        userRowIndex = index + 2;
        usuarioEncontrado = row;
        return true;
      }
      return false;
    });

    if (!usuarioEncontrado || userRowIndex === -1) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    const senhaPlanilha = (usuarioEncontrado[colMap.senha] || "").toString().trim();
    if (senhaPlanilha !== senhaAtual.toString().trim()) {
      return res.status(401).json({ erro: "Senha atual incorreta." });
    }

    const colSenhaLetter = columnToLetter(colMap.senha + 1);
    const colPadraoLetter = columnToLetter(colMap.acessosPadrao + 1);

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!${colSenhaLetter}${userRowIndex}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[novaSenhaStr]] }
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!${colPadraoLetter}${userRowIndex}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [["0"]] }
    });

    res.json({ sucesso: true, mensagem: "Senha atualizada com sucesso!" });
  } catch (error) {
    console.error("[AUTH] Erro ao trocar senha:", error);
    res.status(500).json({ erro: "Erro interno ao trocar a senha." });
  }
});

// Middleware para bloquear somente-leitores em mutações (editores, gerentes e administradores permitidos)
const editorOnly = (req, res, next) => {
  const sessao = validarSessao(req);
  if (!sessao) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  const nivelNorm = String(sessao.nivel || "").trim().toLowerCase();
  if (nivelNorm !== "editor" && nivelNorm !== "gerente" && nivelNorm !== "adm" && nivelNorm !== "admin" && nivelNorm !== "administrador") {
    return res.status(403).json({ erro: "Seu nível de acesso não permite modificar dados. Apenas editores, gerentes e administradores podem editar." });
  }
  req.sessao = sessao;
  next();
};

// Middleware exclusivo para administradores
const adminOnly = (req, res, next) => {
  const sessao = validarSessao(req);
  if (!sessao) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  if (sessao.nivel !== "adm") {
    return res.status(403).json({ erro: "Acesso negado. Apenas administradores podem acessar esta funcionalidade." });
  }
  req.sessao = sessao;
  next();
};

function columnToLetter(column) {
  let temp = "";
  let letter = "";
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

const defaultHeaders = [
  "PREFIXO",
  "DIGITO",
  "MUNICIPIO",
  "ANO",
  "PROCESSOS",
  "INTERESSADO",
  "CATEGORIA",
  "TIPO",
  "OBJETO",
  "VALOR OF",
  "VLR PLANILHA",
  "STATUS",
  "LOCALIZACAO",
  "DATA",
  "CNPJ",
  "CAM",
  "GAB-SEDUC",
  "CASA CIVIL",
  "AGRUPAMENTO",
  "VLR DIFERENCA",
  "OBSERVACAO",
  "ANOTACAO",
  "CONTATO",
  "APONTAMENTO",
  "ALERTA",
  "ULTIMA EDICAO LOGIN",
  "DATA/HORA EDICAO",
  "MARCA",
  "TIPO AUDITORIO",
  "QUADRA",
  "PATIO",
  "REFEITORIO",
  "BANHEIROS",
  "OFICIO",
  "METRAGEM (M²)",
  "DETALHAMENTO ITENS",
  "DEMAIS OBSERVACOES",
  "EXECUTIVO",
  "ANALISTA",
  "ESCALA",
  "CONTAS"
];

async function getAllRows() {
  const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const allSheets = response.data.sheets;

  // Se a aba 'todos' estiver presente, os dados sao centralizados nela; senao busca as demais abas
  const hasTodosSheet = allSheets.some(s => s.properties.title.toLowerCase() === 'todos');
  const processSheets = hasTodosSheet 
    ? allSheets.filter(s => s.properties.title.toLowerCase() === 'todos')
    : allSheets.filter(s => s.properties.title !== 'Acessos' && s.properties.title.toLowerCase() !== 'escolas' && s.properties.title.toLowerCase() !== 'escola');

  // IMPORTANTE: nomes de abas com caracteres especiais (/, espaço, etc.)
  // precisam ser envolvidos em aspas simples no range da API
  const ranges = processSheets.map(s => {
    const title = s.properties.title;
    const safeTitle = title.replace(/'/g, "''"); // escapar aspas simples dentro do nome
    return `'${safeTitle}'!A1:ZZ`;
  });

  const batchResponse = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: SPREADSHEET_ID,
    ranges: ranges
  });

  const valueRanges = batchResponse.data.valueRanges || [];

  // Debug logs
  console.log('DEBUG: Total ranges requested:', ranges.length);
  console.log('DEBUG: ValueRanges returned:', valueRanges.length);
  
  let globalHeaders = [];
  let allRows = [];

  valueRanges.forEach((vr, sheetIndex) => {
    const tabName = processSheets[sheetIndex].properties.title;
    const values = vr.values || [];
    if (values.length > 0) {
      if (globalHeaders.length === 0) globalHeaders = values[0];
      const headers = values[0];
      const validRows = [];

      values.slice(1).forEach((row, index) => {
        // 1. Pular linhas totalmente em branco
        if (!row || row.length === 0 || row.every(cell => !cell || String(cell).trim() === "")) {
          return;
        }

        // 2. Pular linhas de totais / resumos
        const isSummary = row.some(cell => {
          if (!cell) return false;
          const cleanCell = String(cell).toLowerCase().trim();
          
          if (
            cleanCell.startsWith("total") || 
            cleanCell.includes("total geral") || 
            cleanCell.includes("total a pagar") ||
            cleanCell.includes("total 1+2") ||
            cleanCell.includes("obsersavação: processos abertos") ||
            cleanCell === "soma"
          ) {
            return true;
          }
          return false;
        });

        if (isSummary) return;

        const item = {};
        headers.forEach((header, colIndex) => {
          const cleanHeader = (header && String(header).trim()) ? String(header).trim() : (defaultHeaders[colIndex] || `Coluna_${colIndex}`);
          item[cleanHeader] = row[colIndex] || "";
        });
        item._rowNumber = index + 2;
        item._tabName = tabName;
        validRows.push(item);
      });
      allRows = allRows.concat(validRows);
    }
  });

  // Debug final count
  console.log('DEBUG: Total rows collected:', allRows.length);
  console.log('DEBUG: Headers count:', globalHeaders.length);

  return { rows: allRows, headers: globalHeaders };
}

app.get("/api/version", (req, res) => {
  res.json({ version: "1.0.8", timestamp: "2026-10-19T16:25:00Z" });
});

app.get("/api/registros", authMiddleware, async (req, res) => {
  try {
    const data = await getAllRows();
    res.json(data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao buscar dados da planilha." });
  }
});

function mapDataToRow(data, headers, originalRow = [], user = null) {
  const formatMoney = (val) => {
    if (val === undefined || val === null || val === "") return "";
    return Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  
  return headers.map((h, i) => {
    const hDef = (h && String(h).trim()) ? String(h).trim() : (defaultHeaders[i] || "");
    const hLow = hDef.toLowerCase();
    let val = undefined;
    
    if (hLow.includes('digito') || hLow.includes('dígito')) {
      const d = data.DIGITO !== undefined ? data.DIGITO : (data.digito !== undefined ? data.digito : data['DÍGITO']);
      if (d !== undefined && d !== null && String(d).trim() !== '') {
        const clean = String(d).replace(/\D/g, '').slice(0, 3);
        val = clean.startsWith('0') ? ("'" + clean) : clean;
      } else {
        val = "";
      }
    } else if (hLow.includes('prefixo')) {
      val = data.prefixo;
    } else if (hLow === 'municipio' || hLow === 'município' || hLow.includes('munic')) {
      val = data.municipio || data.MUNICIPIO;
    } else if (hLow.includes('processo')) {
      val = data.numero || data.PROCESSOS || data.processos || data.Processo;
    } else if (hLow.includes('interessado')) {
      val = data.interessado || data.INTERESSADO;
    } else if (hLow.includes('objeto')) {
      val = data.objeto !== undefined ? data.objeto : data.OBJETO;
    } else if (hLow.includes('valor of') || hLow === 'valor of.' || hLow.includes('oficial')) {
      val = formatMoney(data.valorOf !== undefined ? data.valorOf : data['VALOR OF']);
    } else if (hLow.includes('planilha') || hLow === 'vlr planilha') {
      val = formatMoney(data.valorPlan !== undefined ? data.valorPlan : data['VLR PLANILHA']);
    } else if (hLow.includes('diferen') || hLow === 'vlr diferenca') {
      val = formatMoney(data.diferenca !== undefined ? data.diferenca : data['VLR DIFERENCA']);
    } else if (hLow === 'status') {
      val = data.status !== undefined ? data.status : data.STATUS;
    } else if (hLow.includes('localiza')) {
      val = data.localizacao !== undefined ? data.localizacao : data.LOCALIZACAO;
    } else if (hLow.includes('observa') || hLow.includes('obs')) {
      val = data.obs !== undefined ? data.obs : (data.OBSERVACAO !== undefined ? data.OBSERVACAO : data.observacao);
    } else if (hLow === 'data' || (hLow.startsWith('data') && !hLow.includes('hora') && !hLow.includes('edicao') && !hLow.includes('edição') && !hLow.includes('acesso'))) {
      let dVal = (data.data !== undefined && data.data !== null) ? data.data : (data.DATA !== undefined ? data.DATA : '');
      dVal = String(dVal).trim();
      if (dVal && dVal !== '-') {
        // Normaliza para formato padrão DD/MM/AAAA com 2 dígitos
        const isoMatch = dVal.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        const brMatch = dVal.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        const gvizMatch = dVal.match(/Date\((\d{4}),\s*(\d+),\s*(\d+)/i);
        if (isoMatch) {
          val = `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
        } else if (brMatch) {
          val = `${brMatch[1].padStart(2, '0')}/${brMatch[2].padStart(2, '0')}/${brMatch[3]}`;
        } else if (gvizMatch) {
          const d = String(gvizMatch[3]).padStart(2, '0');
          const m = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
          val = `${d}/${m}/${gvizMatch[1]}`;
        } else {
          val = dVal;
        }
      } else {
        // Se veio em branco na requisição:
        // Se a linha existente já tinha data, PRESERVA! Não apaga!
        if (originalRow && originalRow[i] && String(originalRow[i]).trim() !== '') {
          val = originalRow[i];
        } else {
          // Em novo cadastro sem data informada, grava a data corrente de hoje
          const now = new Date();
          val = now.toLocaleDateString('pt-BR');
        }
      }
    } else if (hLow.includes('anota')) {
      val = data.anotacao !== undefined ? data.anotacao : data.ANOTACAO;
    } else if (hLow.includes('apontamento')) {
      val = data.apontamento !== undefined ? data.apontamento : data.APONTAMENTO;
    } else if (hLow === 'alerta') {
      val = data.alerta !== undefined ? data.alerta : data.ALERTA;
    } else if (hLow === 'marca' || hLow.includes('marcado')) {
      val = data.marca !== undefined ? data.marca : data.MARCA;
    } else if (hLow === 'categoria') {
      val = data.categoria !== undefined ? data.categoria : data.CATEGORIA;
    } else if (hLow === 'tipo') {
      val = data.tipo !== undefined ? data.tipo : data.TIPO;
    } else if (hLow === 'cam') {
      const c = (data.CAM !== undefined ? data.CAM : data.cam);
      if (c !== undefined) {
        val = (c === '1' || c === 1 || c === true || String(c).toLowerCase() === 'sim') ? '1' : '0';
      }
    } else if (hLow === 'gab' || hLow.includes('gab-seduc') || hLow.includes('gabinete')) {
      const g = (data.GAB !== undefined ? data.GAB : (data['GAB-SEDUC'] !== undefined ? data['GAB-SEDUC'] : data.gab));
      if (g !== undefined) {
        val = (g === '1' || g === 1 || g === true || String(g).toLowerCase() === 'sim') ? '1' : '0';
      }
    } else if (hLow === 'cc' || hLow.includes('casa civil')) {
      const cc = (data.CC !== undefined ? data.CC : (data['CASA CIVIL'] !== undefined ? data['CASA CIVIL'] : data.cc));
      if (cc !== undefined) {
        val = (cc === '1' || cc === 1 || cc === true || String(cc).toLowerCase() === 'sim') ? '1' : '0';
      }
    } else if (hLow === 'ano') {
      val = data.ano !== undefined ? data.ano : data.ANO;
    } else if (hLow.includes('agrupamento')) {
      val = data.agrupamento !== undefined ? data.agrupamento : data.AGRUPAMENTO;
    } else if (hLow.includes('auditorio') || hLow.includes('auditório')) {
      val = data.tipoAuditorio !== undefined ? data.tipoAuditorio : (data.auditorio !== undefined ? data.auditorio : data['TIPO AUDITORIO']);
    } else if (hLow === 'quadra') {
      val = data.quadra !== undefined ? data.quadra : data.QUADRA;
    } else if (hLow === 'patio' || hLow === 'pátio') {
      val = data.patio !== undefined ? data.patio : data.PATIO;
    } else if (hLow === 'refeitorio' || hLow === 'refeitório') {
      val = data.refeitorio !== undefined ? data.refeitorio : data.REFEITORIO;
    } else if (hLow === 'banheiros' || hLow === 'banheiro') {
      val = data.banheiros !== undefined ? data.banheiros : data.BANHEIROS;
    } else if (hLow === 'oficio' || hLow === 'ofício') {
      val = data.oficio !== undefined ? data.oficio : (data.oficioNumero !== undefined ? data.oficioNumero : data.OFICIO);
    } else if (hLow.includes('metragem')) {
      val = data.metragem !== undefined ? data.metragem : (data.metragemM2 !== undefined ? data.metragemM2 : data['METRAGEM (M²)']);
    } else if (hLow.includes('detalhamento')) {
      val = data.detalhamentoItens !== undefined ? data.detalhamentoItens : data['DETALHAMENTO ITENS'];
    } else if (hLow.includes('demais')) {
      val = data.demaisObservacoes !== undefined ? data.demaisObservacoes : data['DEMAIS OBSERVACOES'];
    } else if (hLow.includes('cnpj')) {
      val = data.cnpj !== undefined ? data.cnpj : (data.CNPJ !== undefined ? data.CNPJ : undefined);
    } else if (hLow.includes('executivo')) {
      const exVal = data.executivo !== undefined ? data.executivo : (data.EXECUTIVO !== undefined ? data.EXECUTIVO : undefined);
      if (exVal !== undefined && String(exVal).trim() !== '') {
        val = String(exVal).trim();
      } else if (exVal !== undefined && String(exVal).trim() === '') {
        // Se vier vazio: limpa quando admin pedir explicitamente _limparExecutivo.
        // Para usuários não-admin (campo oculto), preserva o valor existente na linha.
        const nivelUser = String(user?.nivel || '').trim().toLowerCase();
        const isAdminUser = nivelUser === 'adm' || nivelUser === 'admin' || nivelUser === 'administrador';
        if (isAdminUser && data._limparExecutivo) {
          val = "";
        } else if (originalRow && originalRow[i] && String(originalRow[i]).trim() !== '') {
          val = String(originalRow[i]).trim();
        } else {
          val = "";
        }
      } else {
        val = (originalRow && originalRow[i]) ? String(originalRow[i]).trim() : "";
      }
    } else if (hLow.includes('analista')) {
      val = data.analista !== undefined ? data.analista : (data.ANALISTA !== undefined ? data.ANALISTA : undefined);
    } else if (hLow === 'escala' || hLow.includes('escala') || hLow === 'escola') {
      if (data.escala !== undefined && data.escala !== null && data.escala !== '') {
        val = String(data.escala).trim();
      } else if (data.ESCALA !== undefined && data.ESCALA !== null && data.ESCALA !== '') {
        val = String(data.ESCALA).trim();
      } else if (originalRow && originalRow[i] !== undefined && String(originalRow[i]).trim() !== '') {
        val = String(originalRow[i]).trim();
      } else {
        val = '0';
      }
    } else if (hLow === 'contas' || hLow.includes('inadimpl')) {
      const inad = data.inadimplente !== undefined ? data.inadimplente : (data.CONTAS !== undefined ? data.CONTAS : (data.INADIMPLENTE !== undefined ? data.INADIMPLENTE : undefined));
      if (inad !== undefined && inad !== null) {
        val = (inad === '1' || inad === 1 || inad === true || String(inad).trim() === '1') ? '1' : '0';
      } else {
        val = (originalRow && originalRow[i] !== undefined && originalRow[i] !== null && String(originalRow[i]).trim() !== '') ? String(originalRow[i]).trim() : '0';
      }
    } else if (hLow === 'id' || hLow === 'id_seq' || hLow === 'seq' || hLow === 'chave') {
      val = (originalRow && originalRow[i]) ? originalRow[i] : (data.id || data.seqId || '');
    }

    if (hLow.includes('contato')) {
      if (Array.isArray(data.contatos)) {
        val = data.contatos.map(c => {
          const tel = c.whatsapp || c.telefone;
          if (c.detalhes && tel) return `${c.detalhes.trim()} - ${tel.trim()}`;
          return (c.detalhes || tel || "").trim();
        }).filter(Boolean).join('; ');
      } else if (typeof data.contatos === 'string') {
        val = data.contatos;
      } else if (data.CONTATO !== undefined) {
        val = data.CONTATO;
      }
    }

    if (user && user.nivel !== 'leitor') {
      if (hLow.includes('ultima edicao') || hLow.includes('última edição')) {
        val = user.nome || user.whatsapp || data.ultimaEdicao;
      }
      if (hLow.includes('data/hora')) {
        const now = new Date();
        val = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }
    }

    if (val !== undefined) return val;
    return originalRow[i] ?? ""; // preserve unknown columns
  });
}

app.put("/api/registros/:id", editorOnly, async (req, res) => {
  try {
    const rawId = req.params.id;
    const parts = rawId.split("__");
    
    let tabName, rowNumber;
    if (parts.length >= 2) {
      rowNumber = Number(parts.pop());
      tabName = parts.join("__");
    } else {
      rowNumber = Number(parts[0]);
      // fallback
      const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
      tabName = response.data.sheets[0].properties.title;
    }

    if (!rowNumber || rowNumber < 2) {
      return res.status(400).json({ erro: "Número de linha inválido." });
    }

    const safeTitle = tabName.replace(/'/g, "''");
    let targetRowNumber = rowNumber;

    const headerDefRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${safeTitle}'!A1:ZZ1`
    });
    const headers = (headerDefRes.data.values && headerDefRes.data.values[0]) ? headerDefRes.data.values[0] : [];

    if (headers.length === 0) {
      return res.status(400).json({ erro: "A planilha não possui cabeçalho." });
    }

    let headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${safeTitle}'!A${targetRowNumber}:ZZ${targetRowNumber}` // fetch existing row!
    });
    let existingRow = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : [];

    // Verificação de segurança da chave primária (Nº do Processo):
    // Garante que a linha sendo atualizada corresponde exatamente ao processo pretendido
    const reqProcNum = (req.body.numero || req.body.PROCESSOS || '').trim();
    if (reqProcNum && headers.length > 0) {
      const procColIndex = headers.findIndex(h => {
        const hl = String(h || '').trim().toLowerCase();
        return hl === 'processos' || hl === 'processo' || hl === 'nº processo';
      });
      if (procColIndex !== -1) {
        const currentProcOnRow = (existingRow[procColIndex] || '').trim();
        if (currentProcOnRow && currentProcOnRow !== reqProcNum) {
          console.warn(`[UPDATE] Divergência de linha: Linha ${targetRowNumber} possui processo '${currentProcOnRow}', mas a requisição é para '${reqProcNum}'. Localizando linha correta...`);
          const colLetter = columnToLetter(procColIndex + 1);
          const allProcsRes = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: `'${safeTitle}'!${colLetter}1:${colLetter}`
          });
          const allProcsVals = allProcsRes.data.values || [];
          const foundIdx = allProcsVals.findIndex(r => r && r[0] && String(r[0]).trim() === reqProcNum);
          if (foundIdx > 0) {
            targetRowNumber = foundIdx + 1;
            console.log(`[UPDATE] Linha correta localizada para '${reqProcNum}': Linha ${targetRowNumber}`);
            const realRowRes = await sheets.spreadsheets.values.get({
              spreadsheetId: SPREADSHEET_ID,
              range: `'${safeTitle}'!A${targetRowNumber}:ZZ${targetRowNumber}`
            });
            existingRow = (realRowRes.data.values && realRowRes.data.values[0]) ? realRowRes.data.values[0] : [];
          }
        }
      }
    }

    const updatedRow = mapDataToRow(req.body, headers, existingRow, req.sessao);

    const lastColumn = columnToLetter(headers.length);
    const range = `'${safeTitle}'!A${targetRowNumber}:${lastColumn}${targetRowNumber}`;

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [updatedRow] }
    });
    console.log(`[UPDATE] Linha ${targetRowNumber} da aba '${tabName}' atualizada. Range: ${range}`);

    res.json({
      sucesso: true,
      id: `${tabName}__${targetRowNumber}`,
      _tabName: tabName,
      _rowNumber: targetRowNumber,
      mensagem: "Atualizado com sucesso."
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao atualizar registro." });
  }
});

app.delete("/api/registros/:id", editorOnly, async (req, res) => {
  try {
    const rawId = req.params.id;
    const parts = rawId.split("__");
    
    let tabName, rowNumber;
    if (parts.length >= 2) {
      rowNumber = Number(parts.pop());
      tabName = parts.join("__");
    } else {
      rowNumber = Number(parts[0]);
      const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
      tabName = response.data.sheets[0].properties.title;
    }

    if (!rowNumber || rowNumber < 2) {
      return res.status(400).json({ erro: "Número de linha inválido." });
    }

    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const sheet = meta.data.sheets.find(s => s.properties.title === tabName);
    if (!sheet) {
      return res.status(404).json({ erro: "Aba não encontrada." });
    }
    const sheetId = sheet.properties.sheetId;

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: sheetId,
                dimension: "ROWS",
                startIndex: rowNumber - 1,
                endIndex: rowNumber
              }
            }
          }
        ]
      }
    });

    res.json({ sucesso: true, mensagem: "Registro excluído com sucesso da planilha." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao excluir registro na planilha." });
  }
});

// NOVA ROTA: Apontamento exclusivo para Leitores
app.put("/api/registros/:id/apontamento", authMiddleware, async (req, res) => {
  try {
    if (req.sessao.nivel !== 'leitor' && req.sessao.nivel !== 'adm') {
      return res.status(403).json({ erro: "Somente perfis leitor e adm podem usar esta rota." });
    }

    const rawId = req.params.id;
    const parts = rawId.split("__");
    
    let tabName, rowNumber;
    if (parts.length >= 2) {
      rowNumber = Number(parts.pop());
      tabName = parts.join("__");
    } else {
      rowNumber = Number(parts[0]);
      const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
      tabName = response.data.sheets[0].properties.title;
    }

    if (!rowNumber || rowNumber < 2) {
      return res.status(400).json({ erro: "Número de linha inválido." });
    }

    const headerDefRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${tabName}!A1:ZZ1`
    });
    const headers = (headerDefRes.data.values && headerDefRes.data.values[0]) ? headerDefRes.data.values[0] : [];

    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${tabName}!A${rowNumber}:ZZ${rowNumber}`
    });
    const existingRow = (existingRes.data.values && existingRes.data.values[0]) ? existingRes.data.values[0] : [];

    const { apontamento } = req.body;
    if (!apontamento || !apontamento.trim()) {
      return res.status(400).json({ erro: "Mensagem de apontamento vazia." });
    }

    const now = new Date();
    const dh = now.toLocaleString('pt-BR', { timeZone: 'America/Porto_Velho', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const novaMensagem = `[${dh}] ${req.sessao.nome || req.sessao.whatsapp}: ${apontamento.trim()}`;

    // Update row logic
    const updatedRow = headers.map((h, i) => {
      const hLow = (h || "").toLowerCase().trim();
      if (hLow.includes('apontamento')) {
        const msgAtual = existingRow[i] || "";
        return msgAtual ? msgAtual + "; " + novaMensagem : novaMensagem;
      }
      if (hLow === 'alerta') return "1"; // Seta o alerta
      return existingRow[i] ?? ""; // Mantém o resto
    });

    const lastColumn = columnToLetter(headers.length);
    const range = `${tabName}!A${rowNumber}:${lastColumn}${rowNumber}`;

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: range,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [updatedRow] }
    });

    res.json({ sucesso: true, mensagem: "Apontamento salvo com sucesso." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao salvar apontamento: " + (error.stack || error.message || String(error)) });
  }
});

app.post("/api/registros", editorOnly, async (req, res) => {
  try {
    // Alvo direto: aba 'todos' (ou req.body.tabName / req.body.prefixo como fallback)
    let tabName = req.body.tabName || 'todos';
    
    // Verifica se a aba 'todos' existe na planilha, senao usa prefixo ou primeira aba
    const metaResponse = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const sheetExists = metaResponse.data.sheets.some(s => s.properties.title.toLowerCase() === tabName.toLowerCase());
    if (!sheetExists) {
      tabName = req.body.prefixo || metaResponse.data.sheets[0].properties.title;
    } else {
      const match = metaResponse.data.sheets.find(s => s.properties.title.toLowerCase() === tabName.toLowerCase());
      if (match) tabName = match.properties.title;
    }

    const safeTitle = tabName.replace(/'/g, "''");
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${safeTitle}'!A1:ZZ1`
    });
    
    const headers = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : [];
    if (headers.length === 0) {
      return res.status(400).json({ erro: `A aba ${tabName} não existe ou não tem cabeçalho.` });
    }

    // Prevenção de duplicações: se o processo já existe na planilha, atualiza a linha em vez de criar duplicata fora de ordem
    const reqProcNum = (req.body.numero || req.body.PROCESSOS || '').trim();
    if (reqProcNum && headers.length > 0) {
      const procColIndex = headers.findIndex(h => {
        const hl = String(h || '').trim().toLowerCase();
        return hl === 'processos' || hl === 'processo' || hl === 'nº processo';
      });
      if (procColIndex !== -1) {
        const colLetter = columnToLetter(procColIndex + 1);
        const allProcsRes = await sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: `'${safeTitle}'!${colLetter}1:${colLetter}`
        });
        const allProcsVals = allProcsRes.data.values || [];
        const foundIdx = allProcsVals.findIndex(r => r && r[0] && String(r[0]).trim() === reqProcNum);
        if (foundIdx > 0) {
          const existingRowNum = foundIdx + 1;
          console.log(`[INSERT -> UPDATE] Processo '${reqProcNum}' já existe na linha ${existingRowNum}. Atualizando registro existente para evitar duplicação.`);
          const realRowRes = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: `'${safeTitle}'!A${existingRowNum}:ZZ${existingRowNum}`
          });
          const existingRow = (realRowRes.data.values && realRowRes.data.values[0]) ? realRowRes.data.values[0] : [];
          const updatedRow = mapDataToRow(req.body, headers, existingRow, req.sessao);
          const lastColumn = columnToLetter(headers.length);
          const range = `'${safeTitle}'!A${existingRowNum}:${lastColumn}${existingRowNum}`;

          await sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range,
            valueInputOption: "USER_ENTERED",
            requestBody: { values: [updatedRow] }
          });

          return res.json({
            sucesso: true,
            id: `${tabName}__${existingRowNum}`,
            _tabName: tabName,
            _rowNumber: existingRowNum,
            mensagem: "Processo já existente atualizado com sucesso."
          });
        }
      }
    }

    const newRow = mapDataToRow(req.body, headers, [], req.sessao);
    const lastColLetter = columnToLetter(headers.length);
    const appendRes = await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${safeTitle}'!A:${lastColLetter}`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [newRow] }
    });

    let newRowNum = null;
    if (appendRes.data && appendRes.data.updates && appendRes.data.updates.updatedRange) {
      const match = appendRes.data.updates.updatedRange.match(/!A(\d+):/i) || appendRes.data.updates.updatedRange.match(/(\d+)$/);
      if (match) newRowNum = Number(match[1]);
    }

    console.log(`[INSERT] Novo registro adicionado na aba '${tabName}' (Linha ${newRowNum || 'fim'}). Range: '${safeTitle}'!A:${lastColLetter}`);

    res.json({
      sucesso: true,
      id: newRowNum ? `${tabName}__${newRowNum}` : undefined,
      _tabName: tabName,
      _rowNumber: newRowNum,
      mensagem: "Novo registro inserido com sucesso."
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao inserir registro." });
  }
});

// ====== ENDPOINTS: GERENCIAMENTO DE ACESSOS (ADMIN ONLY) ======

function getAcessosColMap(headerRow = []) {
  const norm = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const headers = (headerRow || []).map(norm);
  const findIdx = (preds, fallback) => {
    for (const p of preds) {
      const i = headers.findIndex(h => p(h));
      if (i !== -1) return i;
    }
    return fallback;
  };
  return {
    nomeCompleto:  findIdx([h => h.includes("nome completo")], 0),
    nomeSimples:   findIdx([h => h.includes("nome simples") || h === "nome"], 1),
    cargo:         findIdx([h => h.includes("cargo") || h.includes("funcao")], 2),
    matricula:     findIdx([h => h.includes("matricula")], 3),
    whatsapp:      findIdx([h => h.includes("whatsapp") || h.includes("telefone") || h.includes("celular")], 4),
    setor:         findIdx([h => h.includes("setor")], 5),
    nivel:         findIdx([h => h.includes("nivel")], 6),
    status:        findIdx([h => h.includes("bloqueado") || h.includes("status") || h.includes("liberado")], 7),
    senha:         findIdx([h => h === "senha"], 8),
    contagem:      findIdx([h => h.includes("contagem")], 9),
    data:          findIdx([h => h.includes("data") || h.includes("ultimo acesso")], 10),
    acessosPadrao: findIdx([h => h.includes("padrao")], 11)
  };
}

async function getAcessosSheetId() {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const sheet = meta.data.sheets.find(s => s.properties.title === "Acessos");
  return sheet ? sheet.properties.sheetId : null;
}

app.get("/api/acessos", adminOnly, async (req, res) => {
  try {
    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A:M"
    });

    const rows = result.data.values || [];
    if (rows.length === 0) {
      return res.json([]);
    }

    const colMap = getAcessosColMap(rows[0] || []);
    const validRows = [];

    rows.slice(1).forEach((row, index) => {
      if (!row || row.length === 0 || row.every(cell => !cell || String(cell).trim() === "")) {
        return;
      }
      const statusRaw = (row[colMap.status] !== undefined && row[colMap.status] !== "" ? row[colMap.status] : "1").toString().trim();
      const status = statusRaw === "0" || statusRaw.toLowerCase() === "bloqueado" ? "bloqueado" : "liberado";
      const nomeSimples = (row[colMap.nomeSimples] || row[colMap.nomeCompleto] || "").trim();
      const nomeCompleto = (row[colMap.nomeCompleto] || nomeSimples).trim();
      validRows.push({
        nome: nomeSimples,
        nomeSimples: nomeSimples,
        nomeCompleto: nomeCompleto,
        cargo: (row[colMap.cargo] || "").trim(),
        matricula: (row[colMap.matricula] || "").trim(),
        whatsapp: (row[colMap.whatsapp] || "").trim(),
        setor: (row[colMap.setor] || "").trim(),
        nivel: (row[colMap.nivel] || "").trim().toLowerCase(),
        status: status,
        senha: (row[colMap.senha] || "0000").toString().trim(),
        contagem: (row[colMap.contagem] || "0").toString().trim(),
        data: (row[colMap.data] || "").toString().trim(),
        acessosSenhaPadrao: Number(row[colMap.acessosPadrao] || "0") || 0,
        _rowNumber: index + 2
      });
    });

    res.json(validRows);
  } catch (error) {
    console.error("[ACESSOS] Erro ao buscar acessos:", error);
    res.status(500).json({ erro: "Erro ao buscar acessos da planilha." });
  }
});

app.post("/api/acessos", adminOnly, async (req, res) => {
  try {
    const { nivel, nome, nomeSimples, nomeCompleto, cargo, matricula, whatsapp, setor, status, senha } = req.body;
    const nomeCompTrim = (nomeCompleto || nome || "").toString().trim();
    const nomeSimpTrim = (nomeSimples || nome || (nomeCompTrim.split(/\s+/)[0] || "")).toString().trim();
    const senhaTrim    = (senha && senha.toString().trim()) ? senha.toString().trim() : "0000";

    if (!whatsapp || !nivel || !nomeCompTrim) {
      return res.status(400).json({ erro: "Nome completo, Telefone/WhatsApp e nível de acesso são obrigatórios." });
    }

    const whatsappTrim = whatsapp.trim();
    const whatsappNorm = whatsappTrim.replace(/\D/g, "");
    const nivelNorm    = nivel.trim().toLowerCase();
    const setorTrim    = (setor || "").trim();
    const cargoTrim    = (cargo || "").trim();
    const matTrim      = (matricula || "").trim();
    const statusVal    = (status === "bloqueado") ? "0" : "1";

    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A1:M"
    });
    const rows = result.data.values || [];
    const headerRow = rows[0] || [];
    const colMap = getAcessosColMap(headerRow);

    // Garante cabeçalho da coluna ACESSOS SENHA PADRAO (L1) se ainda não existir
    if (rows.length > 0 && !headerRow[colMap.acessosPadrao]) {
      const colPadraoLetter = columnToLetter(colMap.acessosPadrao + 1);
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `Acessos!${colPadraoLetter}1`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [["ACESSOS SENHA PADRAO"]] }
      });
    }

    const whatsappExists = rows.slice(1).some(r => (r[colMap.whatsapp] || "").toString().replace(/\D/g, "") === whatsappNorm);
    if (whatsappExists) {
      return res.status(400).json({ erro: "Este Telefone/WhatsApp já está cadastrado." });
    }

    const maxIdx = Math.max(...Object.values(colMap));
    const newRow = new Array(maxIdx + 1).fill("");
    newRow[colMap.nomeCompleto]  = nomeCompTrim;
    newRow[colMap.nomeSimples]   = nomeSimpTrim;
    newRow[colMap.cargo]         = cargoTrim;
    newRow[colMap.matricula]     = matTrim;
    newRow[colMap.whatsapp]      = whatsappTrim;
    newRow[colMap.setor]         = setorTrim;
    newRow[colMap.nivel]         = nivelNorm;
    newRow[colMap.status]        = statusVal;
    newRow[colMap.senha]         = senhaTrim;
    newRow[colMap.contagem]      = "0";
    newRow[colMap.data]          = "";
    newRow[colMap.acessosPadrao] = "0";

    const lastLetter = columnToLetter(maxIdx + 1);
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!A:${lastLetter}`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [newRow] }
    });

    res.json({ sucesso: true, mensagem: "Usuário cadastrado com sucesso." });
  } catch (error) {
    console.error("[ACESSOS] Erro ao cadastrar acesso:", error);
    res.status(500).json({ erro: "Erro ao cadastrar usuário." });
  }
});

app.put("/api/acessos/:row", adminOnly, async (req, res) => {
  try {
    const rowNumber = Number(req.params.row);
    if (!rowNumber || rowNumber < 2) {
      return res.status(400).json({ erro: "Linha inválida." });
    }

    const { nivel, nome, nomeSimples, nomeCompleto, cargo, matricula, whatsapp, setor, status, senha, resetarSenhaPadrao } = req.body;
    const nomeCompTrim = (nomeCompleto || nome || "").toString().trim();
    const nomeSimpTrim = (nomeSimples || nome || (nomeCompTrim.split(/\s+/)[0] || "")).toString().trim();
    const senhaTrim    = (senha && senha.toString().trim()) ? senha.toString().trim() : "0000";

    if (!whatsapp || !nivel || !nomeCompTrim) {
      return res.status(400).json({ erro: "Nome completo, Telefone/WhatsApp e nível de acesso são obrigatórios." });
    }

    const whatsappTrim = whatsapp.trim();
    const nivelNorm    = nivel.trim().toLowerCase();
    const setorTrim    = (setor || "").trim();
    const cargoTrim    = (cargo || "").trim();
    const matTrim      = (matricula || "").trim();
    const statusVal    = (status === "bloqueado") ? "0" : "1";

    // Lê cabeçalho e linha atual para preservar Contagem e Último Acesso intactos
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "Acessos!A1:M1"
    });
    const headerRow = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : [];
    const colMap = getAcessosColMap(headerRow);
    const maxIdx = Math.max(...Object.values(colMap));
    const lastLetter = columnToLetter(maxIdx + 1);

    if (!headerRow[colMap.acessosPadrao]) {
      const colPadraoLetter = columnToLetter(colMap.acessosPadrao + 1);
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `Acessos!${colPadraoLetter}1`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [["ACESSOS SENHA PADRAO"]] }
      });
    }

    const curRowRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!A${rowNumber}:${lastLetter}${rowNumber}`
    });
    const curRow = (curRowRes.data.values && curRowRes.data.values[0]) ? curRowRes.data.values[0] : [];

    const updatedRow = new Array(maxIdx + 1).fill("");
    for (let i = 0; i < curRow.length && i <= maxIdx; i++) {
      updatedRow[i] = curRow[i];
    }

    updatedRow[colMap.nomeCompleto]  = nomeCompTrim;
    updatedRow[colMap.nomeSimples]   = nomeSimpTrim;
    updatedRow[colMap.cargo]         = cargoTrim;
    updatedRow[colMap.matricula]     = matTrim;
    updatedRow[colMap.whatsapp]      = whatsappTrim;
    updatedRow[colMap.setor]         = setorTrim;
    updatedRow[colMap.nivel]         = nivelNorm;
    updatedRow[colMap.status]        = statusVal;
    updatedRow[colMap.senha]         = senhaTrim;
    // Mantém contagem e data preservados da linha atual; zera acessosPadrao se senha != 0000 ou reset solicitado
    const curPadrao = curRow[colMap.acessosPadrao] || "0";
    updatedRow[colMap.acessosPadrao] = (resetarSenhaPadrao || senhaTrim !== "0000") ? "0" : curPadrao;

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Acessos!A${rowNumber}:${lastLetter}${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [updatedRow] }
    });

    res.json({ sucesso: true, mensagem: "Usuário atualizado com sucesso." });
  } catch (error) {
    console.error("[ACESSOS] Erro ao atualizar acesso:", error);
    res.status(500).json({ erro: "Erro ao atualizar usuário: " + (error.message || "") });
  }
});

app.delete("/api/acessos/:row", adminOnly, async (req, res) => {
  try {
    const rowNumber = Number(req.params.row);
    if (!rowNumber || rowNumber < 2) {
      return res.status(400).json({ erro: "Linha inválida." });
    }

    const sheetId = await getAcessosSheetId();
    if (!sheetId) {
      return res.status(400).json({ erro: "Aba Acessos não encontrada." });
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{
          deleteDimension: {
            range: {
              sheetId: sheetId,
              dimension: "ROWS",
              startIndex: rowNumber - 1,
              endIndex: rowNumber
            }
          }
        }]
      }
    });

    res.json({ sucesso: true, mensagem: "Usuário removido com sucesso." });
  } catch (error) {
    console.error("[ACESSOS] Erro ao excluir acesso:", error);
    res.status(500).json({ erro: "Erro ao excluir usuário." });
  }
});


// ====== ENDPOINTS: ESCOLAS ======

const defaultEscolasHeaders = [
  "Código Super", "Super", "MUNICIPIO", "CÓDIGO INEP", "NOME DA ESCOLA",
  "LOCALIZAÇÃO", "Endereço - Nº", "Complemento", "BAIRRO", "CEP",
  "Nº DE TELEFONE", "TOTAL MATRÍCULA", "SALAS DE AULA ULTILIZADAS NA ESCOLA",
  "Diretor", "Contato do Diretor"
];

function normalizarStr(str) {
  if (!str) return '';
  return String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function mapDataToEscolaRow(data, headers, originalRow = [], user = null) {
  return headers.map((h, i) => {
    const hDef = (h && String(h).trim()) ? String(h).trim() : (defaultEscolasHeaders[i] || "");
    const hLow = normalizarStr(hDef);
    let val = undefined;
    
    if (hLow.includes('codigo super') || hLow.includes('cod super')) val = data.codigoSuper;
    else if (hLow === 'super') val = data.super;
    else if (hLow.includes('munic')) val = data.municipio;
    else if (hLow.includes('inep')) val = data.codigoInep;
    else if (hLow === 'cep') val = data.cep;
    
    else if (hLow.includes('sala')) val = data.salas;
    else if (hLow.includes('email') || hLow.includes('e-mail')) val = data.email;
    else if (hLow.includes('rede') || hLow.includes('instagram') || hLow.includes('facebook') || hLow.includes('instagran')) val = data.redesSociais;
    else if (hLow.includes('secretario')) {
      if (hLow.includes('contato') || hLow.includes('telefone') || hLow.includes('celular') || hLow.includes('whats')) {
        val = data.contatoSecretario;
      } else {
        val = data.secretario;
      }
    }
    else if (hLow.includes('diretor') || hLow.includes('gestor')) {
      if (hLow.includes('contato') || hLow.includes('telefone') || hLow.includes('celular') || hLow.includes('whats')) {
        val = data.contatoDiretor;
      } else {
        val = data.diretor;
      }
    }
    else if (hLow.includes('contato') || hLow.includes('celular')) val = data.contatoDiretor;
    else if (hLow.includes('telefone') || hLow.includes('fone')) val = data.telefone;
    else if (hLow.includes('total matricula') || hLow.includes('matricula')) val = data.totalMatricula;
    
    else if (hLow.includes('localiza')) val = data.localizacao;
    else if (hLow.includes('endere')) val = data.endereco;
    else if (hLow.includes('complement')) val = data.complemento;
    else if (hLow.includes('bairro')) val = data.bairro;
    
    else if (hLow.includes('nome da escola') || hLow.includes('escola')) val = data.nome;

    if (val !== undefined) return val;
    return originalRow[i] ?? "";
  });
}

function mapRowToEscolaObj(headers, row) {
  const get = (termos) => {
    // 1. Tenta correspondência EXATA de header primeiro
    for (const t of termos) {
      const idx = headers.findIndex(h => normalizarStr(h) === normalizarStr(t));
      if (idx >= 0) return String(row[idx] || '').trim();
    }
    // 2. Tenta correspondência parcial (includes), ignorando 'codigo' quando busca por 'super'
    for (const t of termos) {
      const idx = headers.findIndex(h => {
        const normH = normalizarStr(h);
        const normT = normalizarStr(t);
        if (normT === 'super' && normH.includes('codigo')) return false;
        return normH.includes(normT);
      });
      if (idx >= 0) return String(row[idx] || '').trim();
    }
    return '';
  };
  const getNum = (termos) => {
    const v = get(termos);
    const n = v ? Number(String(v).replace(/[^\d]/g, '')) : 0;
    return isNaN(n) ? 0 : n;
  };

  const categoria       = get(['categoria da parceria', 'categoria']);
  const nome            = get(['nome da escola | entidade | prefeitura', 'nome escola | entidade | prefeitura', 'nome da escola', 'nome escola', 'escola', 'entidade', 'prefeitura']);
  const alunos          = getNum(['nº de alunos', 'n de alunos', 'alunos', 'total matrícula', 'total matricula', 'matricula']);
  const alunosLaudados  = getNum(['alunos laudados', 'laudados', 'qtde alunos laudados']);
  const modalidade      = get(['modalidade', 'modalidade de atendimento']);
  const inep            = get(['inep', 'codigo inep', 'código inep']);
  const cnpj            = get(['cnpj']);
  const endereco        = get(['endereço', 'endereco', 'endereço - nº', 'logradouro', 'nº']);
  const bairro          = get(['bairro | distrito | aldeia', 'bairro', 'distrito', 'aldeia']);
  const complemento     = get(['complemento', 'complement']);
  const cep             = get(['cep']);
  const competencia     = get(['competência', 'competencia']);
  const superV          = get(['super', 'superintendencia', 'superintendência', 'nome super', 'nome da super', 'cre']);
  const redesSociais    = get(['rede social', 'redes sociais', 'instagram', 'facebook', 'instagran', 'redes']);
  const telefone        = get(['telefone', 'nº de telefone', 'fone']);
  const email           = get(['email da entidade', 'email', 'e-mail']);
  const diretor         = get(['nome do diretor | presidente | prefeito', 'diretor', 'gestor', 'nome diretor', 'nome do diretor', 'prefeito', 'presidente']);
  const contatoDiretor  = get(['contato do diretor', 'contato diretor', 'telefone diretor', 'celular diretor', 'contato']);
  const secretario      = get(['nome do secretário', 'nome do secretario', 'secretario', 'secretário', 'nome secretario', 'nome do secretário']);
  const contatoSecretario = get(['contato do secretário', 'contato do secretario', 'contato secretario', 'telefone secretario', 'celular secretario', 'whats secretario']);
  const salas           = getNum(['quant. salas de aula', 'salas de aula ultilizadas na escola', 'salas de aula', 'sala']);
  const salasAdm        = getNum(['quant. salas administrativas', 'salas administrativas', 'salas adm']);
  const salaAEE         = get(['sala do aee', 'sala de recursos aee', 'sala aee', 'aee']);
  const banheiros       = get(['banheiros']);
  const patio           = get(['pátio', 'patio']);
  const auditorio       = get(['auditório', 'auditorio']);
  const refeitorio      = get(['refeitório (s/n)', 'refeitório', 'refeitorio']);
  const quadra          = get(['quadra (s/n)', 'quadra poliesportiva', 'quadra']);
  const localidade      = get(['localidade (urbana/rural)', 'localidade', 'localização', 'localizacao', 'localiza']);

  // Novos campos complementares de Endereço (Rural & Plus Code)
  const linha           = get(['linha / estrada', 'linha', 'estrada']);
  const rodoviaKm       = get(['rodovia / br e km', 'rodovia', 'br', 'km']);
  const sitioRio        = get(['sítio / fazenda / rio', 'sitio / fazenda / rio', 'sítio', 'sitio', 'rio', 'fazenda', 'gleba']);
  const plusCode        = get(['plus code (google)', 'plus code', 'pluscode', 'google plus code', 'code plus']);

  // Novos campos complementares de Infraestrutura & Espaços
  const acessibilidade      = get(['acessibilidade (s/n)', 'acessibilidade']);
  const patioCoberto        = get(['pátio coberto', 'patio coberto', 'pátio', 'patio']);
  const cozinha             = get(['área de cocção (cozinha)', 'área de cocção', 'area de coccao', 'cozinha']);
  const depositoSeco        = get(['depósito seco (mantimentos)', 'depósito seco', 'deposito seco', 'almoxarifado de mantimento secos']);
  const depositoPereciveis  = get(['depósito de perecíveis (área fria)', 'depósito de perecíveis', 'deposito de pereciveis', 'deposito de pareciveis', 'área fria']);
  const almoxarifadoAdm     = get(['almoxarifado administrativo', 'almoxarifado']);
  const depositoGeral       = get(['depósito geral', 'depósito', 'deposito']);
  const biblioteca          = get(['biblioteca']);
  const dml                 = get(['dml (depósito material limpeza)', 'dml']);
  const quadraCoberta       = get(['quadra coberta', 'se é coberta', 'quadra coberta (s/n)']);
  const quadraPiso          = get(['piso da quadra', 'piso de piso']);
  const labInfo             = get(['laboratório de informática', 'laboratorio de informatica', 'laboratório de informartica']);
  const hall                = get(['hall de acolhimento', 'hall']);
  const ppci                = get(['ppci']);
  const fonteAgua           = get(['fonte de água', 'fonte de agua']);
  const energiaSolar        = get(['energia solar']);
  const tipoAbertura        = get(['tipo de abertura', 'abertura']);
  const tipoForro           = get(['tipo de forro', 'forro']);
  const tipoPiso            = get(['tipo de piso da escola', 'tipo de piso', 'piso']);
  const tipoTelhado         = get(['tipo de telhado', 'telhado', 'cobertura']);
  const muradaGradeada      = get(['fechamentos do perímetro', 'fechamentos do perimetro', 'fechamento do perímetro', 'fechamento do perimetro', 'escola murada ou gradeada', 'escola murado ou gradeado', 'murado ou gradeado', 'murada']);
  const spda                = get(['spda', 'para-raios', 'para raios', 'descargas atmosféricas']);

  return {
    codigoSuper: get(['codigo super', 'cod super', 'cd super']) || superV,
    super: superV,
    categoria: categoria,
    competencia: competencia,
    municipio: get(['municipio', 'município']),
    codigoInep: inep,
    inep: inep,
    cnpj: cnpj,
    nome: nome,
    localizacao: localidade || 'Urbana',
    localidade: localidade || 'Urbana',
    endereco: endereco,
    complemento: complemento,
    bairro: bairro,
    cep: cep,
    linha: linha,
    rodoviaKm: rodoviaKm,
    sitioRio: sitioRio,
    plusCode: plusCode,
    telefone: telefone,
    totalMatricula: alunos,
    alunos: alunos,
    alunosLaudados: alunosLaudados,
    modalidade: modalidade,
    modalidadeStr: modalidade,
    salas: salas,
    salasAula: salas,
    salasAdm: salasAdm,
    salaAEE: salaAEE,
    banheiros: banheiros,
    patio: patio,
    patioCoberto: patioCoberto || patio,
    auditorio: auditorio,
    refeitorio: refeitorio,
    quadra: quadra,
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
    acessibilidade: acessibilidade,
    tipoAbertura: tipoAbertura,
    tipoForro: tipoForro,
    tipoPiso: tipoPiso,
    tipoTelhado: tipoTelhado,
    muradaGradeada: muradaGradeada,
    fechamentoPerimetro: muradaGradeada,
    spda: spda,
    diretor: diretor,
    contatoDiretor: contatoDiretor,
    secretario: secretario,
    contatoSecretario: contatoSecretario,
    email: email,
    redesSociais: redesSociais
  };
}

app.get("/api/escolas", async (req, res) => {
  try {
    const targetSheetId = process.env.ESCOLAS_SHEET_ID || process.env.ENTIDADES_SHEET_ID || "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    let rows = [];

    try {
      const respNova = await sheets.spreadsheets.values.get({
        spreadsheetId: targetSheetId,
        range: "'ENTIDADES'!A1:BS"
      });
      rows = respNova.data.values || [];
    } catch(errAba) {
      try {
        const respNova = await sheets.spreadsheets.values.get({
          spreadsheetId: targetSheetId,
          range: "A1:BS"
        });
        rows = respNova.data.values || [];
      } catch(errGeral) {
        console.warn("Aviso ao ler planilha oficial:", errGeral.message);
      }
    }

    if (rows.length < 2) {
      return res.json({ rows: [], total: 0, aviso: "Planilha oficial vazia ou permissão pendente." });
    }
    
    const headers = rows[0];
    const dataRows = rows.slice(1).map((r, idx) => {
      const rowNum = idx + 2;
      return {
        id: r[5] || (rowNum + "__entidades"),
        linhaPlanilha: rowNum,
        _tabName: "ENTIDADES",
        municipio: r[0] || "",
        categoria: r[1] || "",
        nome: r[2] || "",
        alunos: r[3] || "0",
        totalMatricula: r[3] || "0",
        modalidade: r[4] || "",
        modalidadeStr: r[4] || "",
        inep: r[5] || "",
        codigoInep: r[5] || "",
        cnpj: r[6] || "",
        endereco: r[7] || "",
        bairro: r[8] || "",
        complemento: r[9] || "",
        cep: r[10] || "",
        competencia: r[11] || "",
        linha: r[12] || "",
        rodoviaKm: r[13] || "",
        sitioRio: r[14] || "",
        plusCode: r[15] || "",
        super: r[16] || "",
        codigoSuper: r[16] || "",
        redesSociais: r[17] || "",
        telefone: r[18] || "",
        email: r[19] || "",
        diretor: r[20] || "",
        contatoDiretor: r[21] || "",
        secretario: r[22] || "",
        contatoSecretario: r[23] || "",
        localidade: r[24] || "Urbana",
        salasAula: r[25] || "",
        salas: r[25] || "",
        salasAdm: r[26] || "",
        salaAEE: r[27] || "",
        banheiros: r[28] || "",
        patioCoberto: r[29] || "",
        patio: r[29] || "",
        auditorio: r[30] || "",
        refeitorio: r[31] || "",
        quadra: r[32] || "",
        cozinha: r[33] || "",
        areaCoccao: r[33] || "",
        depositoSeco: r[34] || "",
        depositoPereciveis: r[35] || "",
        almoxarifadoAdm: r[36] || "",
        depositoGeral: r[37] || "",
        deposito: r[37] || "",
        biblioteca: r[38] || "",
        labInfo: r[39] || "",
        hall: r[40] || "",
        dml: r[41] || "",
        quadraCoberta: r[42] || "",
        quadraPiso: r[43] || "",
        acessibilidade: r[44] || "",
        ppci: r[45] || "",
        fonteAgua: r[46] || "",
        energiaSolar: r[47] || "",
        muradaGradeada: r[48] || "",
        tipoAbertura: r[49] || "",
        tipoForro: r[50] || "",
        tipoPiso: r[51] || "",
        tipoTelhado: r[52] || "",
        observacoes: r[53] || "",
        instagram: r[54] || "",
        facebook: r[55] || "",
        youtube: r[56] || "",
        outroSite: r[57] || "",
        semRedeSocial: r[58] || "",
        registradorNome: r[59] || "",
        registradorTelefone: r[60] || "",
        registradorEmail: r[61] || "",
        registradorCargo: r[62] || "",
        codigoLocalizador: r[63] || "",
        dataHora: r[64] || "",
        dataHoraRegistro: r[64] || "",
        usuarioEditor: r[65] || "",
        ip: r[66] || "",
        dispositivo: r[67] || "",
        ...(() => {
          const p = parseAtendimentoEspecialPcdServer(r[68], "0");
          return {
            alunosLaudados: r[68] || "0",
            atendimentoEspecialPcd: r[68] || "",
            atendimentoEspecial: p.atendimentoEspecial,
            alunosPcd: p.alunosPcd
          };
        })(),
        spda: r[69] || "",
        ultimaAtualizacao: r[71] || r[70] || "",
        opcao: tipoFinal,
        dataHoraEdicao: r[74] || r[64] || ""
      };
    }).filter(e => (e.nome && e.nome.length > 1) || (e.municipio && e.municipio.length > 1));

    res.json({ rows: dataRows, total: dataRows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao buscar escolas: " + error.message });
  }
});

app.post("/api/escolas", async (req, res) => {
  try {
    const targetSheetId = process.env.ESCOLAS_SHEET_ID || process.env.ENTIDADES_SHEET_ID || "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    const data = req.body || {};
    const newRow = mapDataToOfficialRow(data, [], req);

    await sheets.spreadsheets.values.append({
      spreadsheetId: targetSheetId,
      range: "'ENTIDADES'!A:BW",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [newRow] }
    });
    res.json({ sucesso: true, mensagem: "Escola cadastrada com sucesso na planilha oficial.", codigoLocalizador: newRow[63], dataHora: newRow[64], dataHoraEdicao: newRow[74] });
  } catch (error) {
    console.error("Erro ao cadastrar escola na planilha:", error);
    res.status(500).json({ erro: "Erro ao cadastrar na planilha: " + error.message });
  }
});

app.put("/api/escolas/:id", editorOnly, async (req, res) => {
  try {
    const targetSheetId = process.env.ESCOLAS_SHEET_ID || process.env.ENTIDADES_SHEET_ID || "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    const rawId = req.params.id;
    const parts = rawId.split("__");
    const rowNumber = Number(parts[0]);

    if (!rowNumber || rowNumber < 2) return res.status(400).json({ erro: "Linha inválida." });

    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: targetSheetId,
      range: `'ENTIDADES'!A${rowNumber}:BW${rowNumber}`
    });
    const existingRow = (existingRes.data.values && existingRes.data.values[0]) ? existingRes.data.values[0] : [];

    const updatedRow = mapDataToOfficialRow(req.body, existingRow, req);

    await sheets.spreadsheets.values.update({
      spreadsheetId: targetSheetId,
      range: `'ENTIDADES'!A${rowNumber}:BW${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [updatedRow] }
    });
    res.json({ sucesso: true, mensagem: "Escola atualizada com sucesso na planilha oficial.", codigoLocalizador: updatedRow[63], dataHora: updatedRow[64], dataHoraEdicao: updatedRow[74] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao atualizar escola: " + error.message });
  }
});

app.delete("/api/escolas/:id", editorOnly, async (req, res) => {
  try {
    const rawId = req.params.id;
    const rowNumber = Number(rawId.split("__")[0]);
    if (!rowNumber || rowNumber < 2) return res.status(400).json({ erro: "Linha inválida." });

    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const sheet = meta.data.sheets.find(s => s.properties.title.toLowerCase() === 'escolas');
    if (!sheet) return res.status(404).json({ erro: "Aba escolas não encontrada." });

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{
          deleteDimension: {
            range: { sheetId: sheet.properties.sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber }
          }
        }]
      }
    });
    res.json({ sucesso: true, mensagem: "Escola excluída." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao excluir escola." });
  }
});


// ====== ENDPOINTS: CONTATOS (52 MUNICIPIOS - GID 1855271818) ======
const CONTATOS_SPREADSHEET_ID = process.env.CONTATOS_SHEET_ID || "1V28gTVd_7DmroxXR6fF0vfHSl5sRtt9L6fr6tVnuz08";

async function getContatosSheetTitle() {
  try {
    const meta = await sheets.spreadsheets.get({ spreadsheetId: CONTATOS_SPREADSHEET_ID });
    const matchGid = (meta.data.sheets || []).find(s => s.properties && Number(s.properties.sheetId) === 1855271818);
    if (matchGid && matchGid.properties && matchGid.properties.title) {
      return matchGid.properties.title;
    }
    if (meta.data.sheets && meta.data.sheets.length > 0) {
      return meta.data.sheets[0].properties.title;
    }
  } catch (err) {
    console.warn("[Contatos] Aviso ao buscar titulo da aba:", err.message);
  }
  return "contatos";
}

const defaultContatosHeaders = [
  "Municipio", "Nome do Prefeito", "celular prefeito", "Nome secretario", "celular secretario", "E-MAIL", "OBSERVACOES", "QTDE ESCOLAS", "QTDE ALUNOS"
];

function mapRowToContatoObj(headers, row) {
  const get = (termos) => {
    for (const t of termos) {
      const idx = headers.findIndex(h => normalizarStr(h) === normalizarStr(t));
      if (idx !== -1 && row[idx] !== undefined) return String(row[idx]).trim();
    }
    return "";
  };
  return {
    municipio: get(['municipio', 'municpio']),
    nomePrefeito: get(['nome do prefeito', 'prefeito', 'nome prefeito']),
    celularPrefeito: get(['celular prefeito', 'telefone prefeito']),
    nomeSecretario: get(['nome secretario', 'secretario', 'nome secretrio']),
    celularSecretario: get(['celular secretario', 'telefone secretario']),
    email: get(['e-mail', 'email']),
    observacoes: get(['observacoes', 'observaes', 'obs']),
    qtdeEscolas: get(['qtde escolas', 'escolas', 'qtd escolas']),
    qtdeAlunos: get(['qtde alunos', 'alunos', 'qtd alunos'])
  };
}

function mapDataToContatoRow(data, headers, originalRow = []) {
  return headers.map((h, i) => {
    const hLow = normalizarStr(h || "");
    let val = undefined;
    if (hLow.includes('municipio')) val = data.municipio;
    else if (hLow.includes('prefeito') && hLow.includes('celular')) val = data.celularPrefeito;
    else if (hLow.includes('prefeito')) val = data.nomePrefeito;
    else if (hLow.includes('secretario') && hLow.includes('celular')) val = data.celularSecretario;
    else if (hLow.includes('secretario')) val = data.nomeSecretario;
    else if (hLow.includes('mail')) val = data.email;
    else if (hLow.includes('observ')) val = data.observacoes;
    else if (hLow.includes('escola')) val = data.qtdeEscolas;
    else if (hLow.includes('aluno')) val = data.qtdeAlunos;

    if (val !== undefined) return val;
    return originalRow[i] !== undefined ? originalRow[i] : "";
  });
}

app.get("/api/contatos", async (req, res) => {
  try {
    let escolasPorMunicipio = {};
    try {
      const respEscolas = await sheets.spreadsheets.values.get({ spreadsheetId: SPREADSHEET_ID, range: "escolas!A1:Z" });
      const rowsE = respEscolas.data.values || [];
      if (rowsE.length > 1) {
        const headersE = rowsE[0];
        rowsE.slice(1).forEach(r => {
          const escObj = mapRowToEscolaObj(headersE, r);
          if (!escObj.municipio) return;
          const munLower = normalizarStr(escObj.municipio);
          if (!escolasPorMunicipio[munLower]) {
            escolasPorMunicipio[munLower] = { ineps: new Set(), totalAlunos: 0 };
          }
          if (escObj.codigoInep) escolasPorMunicipio[munLower].ineps.add(escObj.codigoInep);
          if (escObj.totalMatricula) escolasPorMunicipio[munLower].totalAlunos += (parseInt(escObj.totalMatricula) || 0);
        });
      }
    } catch (e) {
      console.error("Erro ao ler escolas para contatos:", e);
    }

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "contatos!A1:Z"
    });
    const rows = response.data.values || [];
    let headers = rows.length > 0 ? rows[0] : defaultContatosHeaders;

    const dataRows = rows.slice(1).map((r, idx) => {
      let obj = {
        id: (idx + 2) + "_contatos",
        _tabName: "contatos",
        ...mapRowToContatoObj(headers, r)
      };
      
      const munLower = normalizarStr(obj.municipio);
      if (escolasPorMunicipio[munLower]) {
        obj.qtdeEscolas = escolasPorMunicipio[munLower].ineps.size;
        obj.qtdeAlunos = escolasPorMunicipio[munLower].totalAlunos;
      } else {
        obj.qtdeEscolas = 0;
        obj.qtdeAlunos = 0;
      }
      return obj;
    });
    res.json(dataRows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: "Erro ao buscar contatos." });
  }
});

app.post("/api/contatos", editorOnly, async (req, res) => {
  return res.status(403).json({ erro: "Nao e permitido adicionar novas linhas. A planilha possui 52 municipios fixos (linhas 2 a 53)." });
});

// ====== ENDPOINT: CADASTRO GERAL DE ENTIDADES (VERSÃO ESTENDIDA 64 COLUNAS - ABA ENTIDADES) ======
function gerarCodigoLocalizador() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 letras sem I e O para evitar ambiguidade com 1 e 0
  const numeros = "0123456789";
  let l = "";
  let n = "";

  while (l.length < 3) {
    const char = letras.charAt(Math.floor(Math.random() * letras.length));
    if (l.length === 0 || l[l.length - 1] !== char) {
      l += char;
    }
  }
  // Evitar sequências alfabéticas (ex: ABC, BCD) e 3 letras iguais (ex: AAA)
  if ((l.charCodeAt(1) === l.charCodeAt(0) + 1 && l.charCodeAt(2) === l.charCodeAt(1) + 1) ||
      (l[0] === l[1] && l[1] === l[2])) {
    return gerarCodigoLocalizador();
  }

  while (n.length < 3) {
    const num = numeros.charAt(Math.floor(Math.random() * numeros.length));
    if (n.length === 0 || n[n.length - 1] !== num) {
      n += num;
    }
  }
  // Evitar sequências numéricas (ex: 123, 234) ou regressivas (321) e 3 dígitos iguais (ex: 000)
  const d0 = Number(n[0]), d1 = Number(n[1]), d2 = Number(n[2]);
  if ((d1 === d0 + 1 && d2 === d1 + 1) || (d1 === d0 - 1 && d2 === d1 - 1) || (d0 === d1 && d1 === d2)) {
    return gerarCodigoLocalizador();
  }

  return `${l}${n}`;
}

const official68Headers = [
  "Município",
  "Categoria da entidade",
  "Nome da Escola / Conselho Escolar | prefeitura",
  "Nº de Alunos",
  "Modalidade",
  "Código INEP",
  "CNPJ",
  "Endereço (Rua / Av / Linha)",
  "Bairro / Distrito / Linha",
  "Complemento",
  "CEP",
  "Competência",
  "Linha / Estrada",
  "Rodovia / BR & KM",
  "Sítio / Fazenda / Gleba / Rio",
  "Plus Code (Google Maps)",
  "Superintendência de Educação",
  "Rede Social",
  "Telefone da Unidade",
  "E-mail da entidade",
  "Nome do Diretor | Presidente",
  "Contato do Diretor | Presidente",
  "Nome do Secretário(a)",
  "Contato do Secretário(a)",
  "Localidade",
  "QUANT. SALA DE AULA",
  "QUANT. SALA ADM",
  "SALA DO AEE (S/N)",
  "BANHEIROS (QTDE)",
  "PÁTIO COBERTO (S/N)",
  "AUDITÓRIO (S/N)",
  "REFEITÓRIO (S/N)",
  "QUADRA POLIESPORTIVA",
  "ÁREA DE COCÇÃO (COZINHA)",
  "DEPÓSITO SECO (MANTIMENTOS)",
  "DEPÓSITO PERECÍVEIS (ÁREA FRIA)",
  "ALMOXARIFADO ADM",
  "DEPÓSITO GERAL",
  "BIBLIOTECA (S/N)",
  "LAB. DE INFORMÁTICA",
  "HALL DE ACOLHIMENTO",
  "DML (MAT. LIMPEZA)",
  "QUADRA COBERTA (S/N)",
  "PISO DA QUADRA",
  "ACESSIBILIDADE (S/N)",
  "PPCI (PREV. INCÊNDIO)",
  "FONTE DE ÁGUA",
  "ENERGIA SOLAR (S/N)",
  "ESCOLA MURADA / GRADEADA",
  "TIPO DE ABERTURA (PORTAS / JANELAS)",
  "TIPO DE FORRO",
  "TIPO DE PISO",
  "TIPO DE TELHADO",
  "Observações Gerais da Infraestrutura (Opcional)",
  "Instagram",
  "Facebook",
  "YouTube",
  "Outro / Site",
  "Não possui nenhuma rede social ou página na internet",
  "Nome do registrador",
  "Telefone celular registrador",
  "Email registrador",
  "Cargo",
  "codigo localizador",
  "DATA_HORA",
  "USUARIO_EDITOR",
  "IP",
  "DISPOSITIVO",
  "Atendimento Especial; PCD",
  "SPDA (PARA-RAIOS)",
  "PCD",
  "ULTIMA_ATUALIZACAO",
  "OPÇÃO (Sede / Extensão)",
  "ESCOLA_SEDE",
  "DATA_HORA_EDICAO"
];
const official64Headers = official68Headers; // Compatibilidade com referências legadas

function parseAtendimentoEspecialPcdServer(rawVal, fallbackPcd) {
  const s = String(rawVal || "").trim();
  let esp = 0;
  let pcd = parseInt(String(fallbackPcd || "0").replace(/[^\d]/g, ""), 10) || 0;
  if (s.includes(";") || /pcd/i.test(s) || /especial/i.test(s)) {
    const mEsp = s.match(/especial\s*:\s*(\d+)/i);
    const mPcd = s.match(/pcd\s*:\s*(\d+)/i);
    if (mEsp || mPcd) {
      esp = mEsp ? (parseInt(mEsp[1], 10) || 0) : 0;
      if (mPcd) pcd = parseInt(mPcd[1], 10) || 0;
    } else {
      const parts = s.split(";").map(x => parseInt(x.replace(/[^\d]/g, ""), 10) || 0);
      esp = parts[0] || 0;
      if (parts.length > 1) pcd = parts[1] || 0;
    }
  } else {
    esp = parseInt(s.replace(/[^\d]/g, ""), 10) || 0;
  }
  return { atendimentoEspecial: String(esp), alunosPcd: String(pcd) };
}

function mapDataToOfficialRow(data, existingRow = [], req = null) {
  const row = new Array(75).fill("");

  const getVal = (novo, idx) => {
    if (novo !== undefined && novo !== null && novo !== "") {
      return novo.toString().trim();
    }
    return (existingRow && existingRow[idx] !== undefined && existingRow[idx] !== null) ? existingRow[idx].toString().trim() : "";
  };

  row[0] = getVal(data.municipio, 0);
  row[1] = getVal(data.categoria, 1);
  row[2] = getVal(data.nome, 2);
  row[3] = getVal(data.alunos || data.totalMatricula, 3);
  row[4] = getVal(data.modalidade || data.modalidadeStr, 4);
  row[5] = getVal(data.inep || data.codigoInep, 5);
  row[6] = getVal(data.cnpj, 6);
  row[7] = getVal(data.endereco, 7);
  row[8] = getVal(data.bairro, 8);
  row[9] = getVal(data.complemento, 9);
  row[10] = getVal(data.cep, 10);
  row[11] = getVal(data.competencia, 11);
  row[12] = getVal(data.linha, 12);
  row[13] = getVal(data.rodoviaKm, 13);
  row[14] = getVal(data.sitioRio, 14);
  row[15] = getVal(data.plusCode, 15);
  row[16] = getVal(data.super || data.codigoSuper, 16);
  row[17] = getVal(data.redesSociais, 17);
  row[18] = getVal(data.telefone, 18);
  row[19] = getVal(data.email, 19);
  row[20] = getVal(data.diretor, 20);
  row[21] = getVal(data.contatoDiretor, 21);
  row[22] = getVal(data.secretario, 22);
  row[23] = getVal(data.contatoSecretario, 23);
  row[24] = getVal(data.localidade || data.localizacao || "Urbana", 24);
  row[25] = getVal(data.salasAula || data.salas, 25);
  row[26] = getVal(data.salasAdm, 26);
  row[27] = getVal(data.salaAEE, 27);
  row[28] = getVal(data.banheiros, 28);
  row[29] = getVal(data.patioCoberto || data.patio, 29);
  row[30] = getVal(data.auditorio, 30);
  row[31] = getVal(data.refeitorio, 31);
  row[32] = getVal(data.quadra, 32);
  row[33] = getVal(data.cozinha || data.areaCoccao, 33);
  row[34] = getVal(data.depositoSeco, 34);
  row[35] = getVal(data.depositoPereciveis, 35);
  row[36] = getVal(data.almoxarifadoAdm, 36);
  row[37] = getVal(data.depositoGeral || data.deposito, 37);
  row[38] = getVal(data.biblioteca, 38);
  row[39] = getVal(data.labInfo, 39);
  row[40] = getVal(data.hall, 40);
  row[41] = getVal(data.dml, 41);
  row[42] = getVal(data.quadraCoberta, 42);
  row[43] = getVal(data.quadraPiso, 43);
  row[44] = getVal(data.acessibilidade, 44);
  row[45] = getVal(data.ppci, 45);
  row[46] = getVal(data.fonteAgua, 46);
  row[47] = getVal(data.energiaSolar, 47);
  row[48] = getVal(data.fechamentoPerimetro || data.muradaGradeada, 48);
  row[49] = getVal(data.tipoAbertura, 49);
  row[50] = getVal(data.tipoForro, 50);
  row[51] = getVal(data.tipoPiso, 51);
  row[52] = getVal(data.tipoTelhado, 52);
  row[53] = getVal(data.observacoes, 53);
  row[54] = getVal(data.instagram, 54);
  row[55] = getVal(data.facebook, 55);
  row[56] = getVal(data.youtube, 56);
  row[57] = getVal(data.outroSite, 57);
  row[58] = getVal(data.semRedeSocial, 58);
  row[59] = getVal(data.registradorNome, 59);
  row[60] = getVal(data.registradorTelefone, 60);
  row[61] = getVal(data.registradorEmail, 61);
  row[62] = getVal(data.registradorCargo || data.cargo, 62);

  // Coluna 63 (64ª coluna, index 63): codigo localizador
  let codLoc = getVal(data.codigoLocalizador, 63);
  if (!codLoc || codLoc.trim().length < 4) {
    codLoc = gerarCodigoLocalizador();
  }
  row[63] = codLoc.toUpperCase().trim();

  // Coluna 64 (65ª coluna, index 64): DATA_HORA (sempre prevalece a data e hora da edição atual no fuso de Rondônia)
  const agoraFormatado = new Date().toLocaleString("pt-BR", { timeZone: "America/Porto_Velho" });
  row[64] = agoraFormatado;

  // Coluna 65 (66ª coluna, index 65): USUARIO_EDITOR (prioriza quem está logado no sistema)
  let editor = "";
  if (data.usuarioEditor && data.usuarioEditor.toString().trim()) {
    editor = data.usuarioEditor.toString().trim();
  } else if (req && req.sessao && req.sessao.nome) {
    editor = `${req.sessao.nome} (${req.sessao.cargo || req.sessao.setor || req.sessao.nivel || 'CAM'})`;
  } else if (data.registradorNome) {
    editor = data.registradorCargo ? `${data.registradorNome} (${data.registradorCargo})` : data.registradorNome;
  } else {
    editor = getVal(null, 65) || "Usuário do Formulário";
  }
  row[65] = editor;

  // Coluna 66 (67ª coluna, index 66): IP
  let ipDetectado = "";
  if (req) {
    ipDetectado = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.headers["x-real-ip"] || req.socket?.remoteAddress || req.ip || "";
  }
  row[66] = data.ip || ipDetectado || getVal(null, 66);

  // Coluna 67 (68ª coluna, index 67): DISPOSITIVO
  let dispDetectado = "";
  if (data.dispositivo) {
    dispDetectado = data.dispositivo;
  } else if (req && req.headers && req.headers["user-agent"]) {
    const ua = req.headers["user-agent"];
    const os = ua.includes("Windows") ? "Windows" : ua.includes("Android") ? "Android" : ua.includes("iPhone") ? "iPhone (iOS)" : ua.includes("Mac") ? "MacOS" : ua.includes("Linux") ? "Linux" : "Outro";
    const browser = ua.includes("Chrome") ? "Chrome" : ua.includes("Firefox") ? "Firefox" : ua.includes("Safari") ? "Safari" : ua.includes("Edge") ? "Edge" : "Navegador";
    dispDetectado = `${browser} / ${os}`;
  }
  row[67] = dispDetectado || getVal(null, 67);

  // Coluna 68 (69ª coluna, BQ): Atendimento Especial e PCD na mesma célula separados por ';'
  if (data.atendimentoEspecialPcd && String(data.atendimentoEspecialPcd).trim()) {
    row[68] = String(data.atendimentoEspecialPcd).trim();
  } else if (data.atendimentoEspecial !== undefined || data.alunosPcd !== undefined || data.pcd !== undefined) {
    const pExist = parseAtendimentoEspecialPcdServer(existingRow ? existingRow[68] : "", "0");
    const espVal = data.atendimentoEspecial !== undefined ? String(data.atendimentoEspecial).trim() : pExist.atendimentoEspecial;
    const pcdVal = (data.alunosPcd !== undefined ? String(data.alunosPcd) : (data.pcd !== undefined ? String(data.pcd) : pExist.alunosPcd)).trim();
    row[68] = `Atendimento Especial: ${espVal || "0"}; PCD: ${pcdVal || "0"}`;
  } else {
    row[68] = getVal(data.alunosLaudados !== undefined ? data.alunosLaudados : data.laudados, 68);
  }

  // Coluna 69 (70ª coluna, BR): SPDA (Para-raios / Descargas Atmosféricas)
  row[69] = getVal(data.spda, 69);

  // Coluna 70 (71ª coluna, BS): PCD (legado/compatibilidade com planilha)
  row[70] = getVal(data.alunosPcd !== undefined ? data.alunosPcd : data.pcd, 70);

  // Coluna 71 (72ª coluna, BT): ULTIMA_ATUALIZACAO (Servidor CAM: Nome Simples + Data e Hora)
  row[71] = getVal(data.ultimaAtualizacao, 71);

  // Coluna 72 (73ª coluna, BU): OPÇÃO (Sede / Extensão)
  const rawTipoUn = getVal(data.tipoUnidade || data.opcao, 72) || "Sede";
  const isExtUn = rawTipoUn.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("extens");
  row[72] = isExtUn ? "Extensão" : "Sede";

  // Coluna 73 (74ª coluna, BV): ESCOLA_SEDE (Nome da Escola Sede vinculada quando for Extensão)
  row[73] = isExtUn ? getVal(data.escolaSede, 73) : "";

  // Coluna 74 (75ª coluna, BW): DATA_HORA_EDICAO (sempre atualizada em qualquer edição ou novo registro — fuso RO)
  row[74] = agoraFormatado;

  return row;
}

const mapDataToOfficial64Row = mapDataToOfficialRow; // Alias retrocompatível

const DEFAULT_AGENT_EMAIL = "planilha-seduc@gen-lang-client-0043658037.iam.gserviceaccount.com";

// Rota rápida de consulta direta na coluna Código INEP (retorna a Escola Sede cadastrada para esse INEP)
app.get("/api/entidades/inep/:inep", async (req, res) => {
  try {
    const inepAlvo = String(req.params.inep || "").replace(/\D/g, "");
    if (inepAlvo.length < 4) {
      return res.json({ encontrada: false, inep: inepAlvo });
    }
    const ENTIDADES_SHEET_ID = "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    let targetSheetTitle = "ENTIDADES";
    try {
      const meta = await sheets.spreadsheets.get({ spreadsheetId: ENTIDADES_SHEET_ID });
      const sheetList = meta.data.sheets || [];
      const matchEnt = sheetList.find(s => (s.properties.title || "").trim().toLowerCase().includes("entidade"));
      if (matchEnt) targetSheetTitle = matchEnt.properties.title;
      else if (sheetList.length > 0) targetSheetTitle = sheetList[0].properties.title;
    } catch (e) {}

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: ENTIDADES_SHEET_ID,
      range: `'${targetSheetTitle}'!A2:BV`
    });
    const rows = response.data.values || [];
    let match = null;
    let temSede = false;
    const extensoesSet = new Set();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || [];
      const rowInep = String(r[5] || "").replace(/\D/g, "");
      if (rowInep !== inepAlvo || !(r[2] || "").trim()) continue;
      const tipoRaw = String(r[72] || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const isExt = tipoRaw.includes("extens");
      if (isExt) {
        const nomeNorm = (r[2] || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        extensoesSet.add(nomeNorm || `row_${i}`);
      } else {
        temSede = true;
        match = {
          encontrada: true,
          linhaPlanilha: i + 2,
          inep: rowInep,
          codigoInep: rowInep,
          nome: (r[2] || "").trim(),
          municipio: (r[0] || "").trim(),
          categoria: (r[1] || "").trim(),
          competencia: (r[11] || "").trim(),
          super: (r[16] || "").trim(),
          tipoUnidade: "Sede"
        };
      }
    }
    const totalUnidades = (temSede ? 1 : 0) + extensoesSet.size;
    if (match) return res.json({ ...match, totalUnidades: Math.max(1, totalUnidades) });
    return res.json({ encontrada: false, inep: inepAlvo, totalUnidades });
  } catch (error) {
    console.error("Erro ao consultar INEP:", error);
    res.status(500).json({ encontrada: false, erro: error.message });
  }
});

// Rota de listagem de entidades da planilha oficial (74 colunas até BV)
app.get("/api/entidades", async (req, res) => {
  try {
    const ENTIDADES_SHEET_ID = "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    let targetSheetTitle = "ENTIDADES";
    try {
      const meta = await sheets.spreadsheets.get({ spreadsheetId: ENTIDADES_SHEET_ID });
      const sheetList = meta.data.sheets || [];
      const matchEnt = sheetList.find(s => {
        const title = (s.properties.title || '').trim().toLowerCase();
        return title === 'entidades' || title.includes('entidade');
      });
      const gid0 = sheetList.find(s => s.properties && s.properties.sheetId === 0);
      if (matchEnt) targetSheetTitle = matchEnt.properties.title;
      else if (gid0) targetSheetTitle = gid0.properties.title;
      else if (sheetList.length > 0) targetSheetTitle = sheetList[0].properties.title;
    } catch(e) {}

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: ENTIDADES_SHEET_ID,
      range: `'${targetSheetTitle}'!A1:BW`
    });

    const values = response.data.values || [];
    if (values.length < 2) {
      return res.json({ rows: [], total: 0, planilhaId: ENTIDADES_SHEET_ID, aba: targetSheetTitle });
    }

    const rows = values.slice(1).map((r, idx) => {
      const rowNum = idx + 2;
      const tipoRaw = (r[72] || "").trim();
      const isExtRow = tipoRaw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("extens");
      const tipoFinal = isExtRow ? "Extensão" : "Sede";
      return {
        id: isExtRow ? `${r[5] || 'ent'}_ext_${rowNum}` : (r[5] || `ent_${rowNum}`),
        linhaPlanilha: rowNum,
        tipoUnidade: tipoFinal,
        escolaSede: isExtRow ? (r[73] || "") : "",
        municipio: r[0] || "",
        categoria: r[1] || "",
        nome: r[2] || "",
        alunos: r[3] || "0",
        totalMatricula: r[3] || "0",
        modalidade: r[4] || "",
        inep: r[5] || "",
        codigoInep: r[5] || "",
        cnpj: r[6] || "",
        endereco: r[7] || "",
        bairro: r[8] || "",
        complemento: r[9] || "",
        cep: r[10] || "",
        competencia: r[11] || "",
        linha: r[12] || "",
        rodoviaKm: r[13] || "",
        sitioRio: r[14] || "",
        plusCode: r[15] || "",
        super: r[16] || "",
        redesSociais: r[17] || "",
        telefone: r[18] || "",
        email: r[19] || "",
        diretor: r[20] || "",
        contatoDiretor: r[21] || "",
        secretario: r[22] || "",
        contatoSecretario: r[23] || "",
        localidade: r[24] || "Urbana",
        salasAula: r[25] || "",
        salasAdm: r[26] || "",
        salaAEE: r[27] || "",
        banheiros: r[28] || "",
        patioCoberto: r[29] || "",
        patio: r[29] || "",
        auditorio: r[30] || "",
        refeitorio: r[31] || "",
        quadra: r[32] || "",
        cozinha: r[33] || "",
        areaCoccao: r[33] || "",
        depositoSeco: r[34] || "",
        depositoPereciveis: r[35] || "",
        almoxarifadoAdm: r[36] || "",
        depositoGeral: r[37] || "",
        deposito: r[37] || "",
        biblioteca: r[38] || "",
        labInfo: r[39] || "",
        hall: r[40] || "",
        dml: r[41] || "",
        quadraCoberta: r[42] || "",
        quadraPiso: r[43] || "",
        acessibilidade: r[44] || "",
        ppci: r[45] || "",
        fonteAgua: r[46] || "",
        energiaSolar: r[47] || "",
        muradaGradeada: r[48] || "",
        tipoAbertura: r[49] || "",
        tipoForro: r[50] || "",
        tipoPiso: r[51] || "",
        tipoTelhado: r[52] || "",
        observacoes: r[53] || "",
        instagram: r[54] || "",
        facebook: r[55] || "",
        youtube: r[56] || "",
        outroSite: r[57] || "",
        semRedeSocial: r[58] || "",
        registradorNome: r[59] || "",
        registradorTelefone: r[60] || "",
        registradorEmail: r[61] || "",
        registradorCargo: r[62] || "",
        codigoLocalizador: r[63] || "",
        dataHora: r[64] || "",
        dataHoraRegistro: r[64] || "",
        usuarioEditor: r[65] || "",
        ip: r[66] || "",
        dispositivo: r[67] || "",
        ...(() => {
          const p = parseAtendimentoEspecialPcdServer(r[68], "0");
          return {
            alunosLaudados: r[68] || "0",
            atendimentoEspecialPcd: r[68] || "",
            atendimentoEspecial: p.atendimentoEspecial,
            alunosPcd: p.alunosPcd
          };
        })(),
        spda: r[69] || "",
        ultimaAtualizacao: r[71] || r[70] || "",
        opcao: tipoFinal,
        dataHoraEdicao: r[74] || r[64] || ""
      };
    }).filter(e => e.nome && e.nome.trim().length > 0);

    // Chave primária INEP para SEDE (não se repete como Sede); Extensões podem compartilhar o INEP da Sede
    const mapaPorChave = new Map();
    const semInep = [];
    rows.forEach(item => {
      const inepClean = String(item.inep || "").replace(/\D/g, "");
      const isExt = item.tipoUnidade === "Extensão";
      if (inepClean.length >= 4) {
        if (isExt) {
          const nomeK = String(item.nome || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          mapaPorChave.set(`EXT::${inepClean}::${nomeK || item.linhaPlanilha}`, item);
        } else {
          mapaPorChave.set(`SEDE::${inepClean}`, item);
        }
      } else {
        semInep.push(item);
      }
    });
    const rowsUnicas = [...Array.from(mapaPorChave.values()), ...semInep];

    res.json({ rows: rowsUnicas, total: rowsUnicas.length, planilhaId: ENTIDADES_SHEET_ID, aba: targetSheetTitle });
  } catch (error) {
    console.error("Erro ao listar entidades:", error);
    res.status(500).json({ erro: error.message });
  }
});

app.post("/api/entidades", async (req, res) => {
  try {
    const data = req.body || {};
    // Planilha Oficial Estrita: 1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI
    const ENTIDADES_SHEET_ID = "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
    
    // Tenta encontrar a aba exata e garante no mínimo 70 colunas (A..BR) para SPDA
    let targetSheetTitle = "ENTIDADES";
    let targetSheetObj = null;
    try {
      const meta = await sheets.spreadsheets.get({ spreadsheetId: ENTIDADES_SHEET_ID });
      const sheetList = meta.data.sheets || [];
      const matchEnt = sheetList.find(s => {
        const title = (s.properties.title || '').trim().toLowerCase();
        return title === 'entidades' || title.includes('entidade');
      });
      const gid0 = sheetList.find(s => s.properties && s.properties.sheetId === 0);
      targetSheetObj = matchEnt || gid0 || (sheetList.length > 0 ? sheetList[0] : null);
      if (targetSheetObj) {
        targetSheetTitle = targetSheetObj.properties.title;
        const curCols = targetSheetObj.properties?.gridProperties?.columnCount || 69;
        if (curCols < official68Headers.length) {
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId: ENTIDADES_SHEET_ID,
            requestBody: {
              requests: [{
                appendDimension: {
                  sheetId: targetSheetObj.properties.sheetId,
                  dimension: "COLUMNS",
                  length: official68Headers.length - curCols
                }
              }]
            }
          });
        }
      }
    } catch(errMeta) {
      console.warn("Aviso ao buscar metadados das abas:", errMeta.message);
    }

    // Lê todas as linhas existentes até a coluna BW (75 colunas)
    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: ENTIDADES_SHEET_ID,
      range: `'${targetSheetTitle}'!A:BW`
    });
    const allRows = existingRes.data.values || [];

    // Atualiza cabeçalho A1:BW1 se estiver incompleto (< 75 colunas)
    if (allRows.length === 0 || allRows[0].length === 0 || allRows[0].length < official68Headers.length) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: ENTIDADES_SHEET_ID,
        range: `'${targetSheetTitle}'!A1:BW1`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [official68Headers] }
      });
      if (allRows.length === 0) allRows.push(official68Headers);
      else allRows[0] = official68Headers;
    }

    // Identificação para UPDATE vs INSERT — SEDE: INEP é chave primária; EXTENSÃO: compartilha INEP da Sede sem sobrescrevê-la
    const inepInput = (data.inep || data.codigoInep || "").toString().replace(/\D/g, "");
    const cnpjInput = (data.cnpj || "").toString().replace(/\D/g, "");
    const nomeNorm = (data.nome || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const munNorm = (data.municipio || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const isIncomingExtensao = String(data.tipoUnidade || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("extens");
    const isRowExtensao = (r) => String((r && r[72]) || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("extens");

    let existingRowIndex = -1; // 0-based index no array allRows
    let existingRowData = null;

    if (isIncomingExtensao) {
      // Auto-preenche escolaSede a partir da Sede cadastrada com esse INEP caso não tenha vindo no payload
      if (!data.escolaSede && inepInput.length >= 4) {
        for (let i = 1; i < allRows.length; i++) {
          const r = allRows[i] || [];
          const rowInep = (r[5] || "").toString().replace(/\D/g, "");
          if (rowInep === inepInput && !isRowExtensao(r)) {
            data.escolaSede = (r[2] || "").toString().trim();
            break;
          }
        }
      }
      // 1. Edição explícita de uma Extensão já existente (mesma linhaPlanilha)
      const rowNumExplicit = Number(data.linhaPlanilha);
      if (rowNumExplicit >= 2 && rowNumExplicit <= allRows.length) {
        const candidate = allRows[rowNumExplicit - 1] || [];
        if (isRowExtensao(candidate)) {
          existingRowIndex = rowNumExplicit - 1;
          existingRowData = candidate;
        }
      }
      // 2. Extensão existente com mesmo INEP + mesmo nome normalizado
      if (existingRowIndex === -1 && inepInput.length >= 4 && nomeNorm.length >= 2) {
        for (let i = 1; i < allRows.length; i++) {
          const r = allRows[i] || [];
          if (!isRowExtensao(r)) continue;
          const rowInep = (r[5] || "").toString().replace(/\D/g, "");
          const rowNome = (r[2] || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (rowInep === inepInput && rowNome === nomeNorm) {
            existingRowIndex = i;
            existingRowData = r;
          }
        }
      }
    } else {
      // MODO SEDE — 1. PRIORIDADE MÁXIMA ABSOLUTA: CHAVE PRIMÁRIA INEP (impede duplicação de INEP como Sede!)
      if (inepInput.length >= 4) {
        for (let i = 1; i < allRows.length; i++) {
          const r = allRows[i] || [];
          if (isRowExtensao(r)) continue;
          const rowInep = (r[5] || "").toString().replace(/\D/g, "");
          if (rowInep === inepInput) {
            existingRowIndex = i;
            existingRowData = r;
          }
        }
      }

      // 2. Linha explícita informada (se não achou por INEP)
      if (existingRowIndex === -1) {
        const rowNumExplicit = Number(data.linhaPlanilha);
        if (rowNumExplicit >= 2 && rowNumExplicit <= allRows.length) {
          const candidate = allRows[rowNumExplicit - 1] || [];
          const candNome = (candidate[2] || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (!isRowExtensao(candidate) && nomeNorm && (candNome.includes(nomeNorm) || nomeNorm.includes(candNome))) {
            existingRowIndex = rowNumExplicit - 1;
            existingRowData = candidate;
          }
        }
      }

      // 3. Fallback por CNPJ ou Nome + Município (para cadastros Sede sem INEP)
      if (existingRowIndex === -1) {
        for (let i = 1; i < allRows.length; i++) {
          const r = allRows[i] || [];
          if (isRowExtensao(r)) continue;
          const rowCnpj = (r[6] || "").toString().replace(/\D/g, "");
          const rowNome = (r[2] || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const rowMun = (r[0] || "").toString().trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

          if (cnpjInput.length === 14 && rowCnpj === cnpjInput) {
            existingRowIndex = i;
            existingRowData = r;
            break;
          }
          if (nomeNorm.length >= 3 && rowNome === nomeNorm && (munNorm.length === 0 || rowMun === munNorm)) {
            existingRowIndex = i;
            existingRowData = r;
            break;
          }
        }
      }
    }

    if (existingRowIndex >= 1) {
      // É EDIÇÃO! Grava exatamente na mesma linha existente, mantendo integridade
      const rowNumber = existingRowIndex + 1; // 1-indexed na planilha
      const updatedRow = mapDataToOfficialRow(data, existingRowData, req);
      const codigoLocalizadorFinal = updatedRow[63];
      const dataHoraFinal = updatedRow[64];
      const usuarioFinal = updatedRow[65];

      await sheets.spreadsheets.values.update({
        spreadsheetId: ENTIDADES_SHEET_ID,
        range: `'${targetSheetTitle}'!A${rowNumber}:BW${rowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [updatedRow] }
      });

      console.log(`✅ Entidade ATUALIZADA com sucesso na linha ${rowNumber} da planilha oficial "${targetSheetTitle}": ${data.nome} (INEP: ${inepInput}) | Localizador: ${codigoLocalizadorFinal} | Data/Hora: ${dataHoraFinal}`);
      return res.json({
        sucesso: true,
        acao: "atualizado",
        linha: rowNumber,
        codigoLocalizador: codigoLocalizadorFinal,
        dataHora: dataHoraFinal,
        usuarioEditor: usuarioFinal,
        mensagem: `Entidade "${data.nome}" atualizada com sucesso na linha ${rowNumber}!`,
        aba: targetSheetTitle
      });
    } else {
      // É CADASTRO NOVO! Sempre começa pela Coluna A ('Município') e anexa linha limpa
      const newRow = mapDataToOfficialRow(data, [], req);
      const codigoLocalizadorFinal = newRow[63];
      const dataHoraFinal = newRow[64];
      const usuarioFinal = newRow[65];

      const appendRes = await sheets.spreadsheets.values.append({
        spreadsheetId: ENTIDADES_SHEET_ID,
        range: `'${targetSheetTitle}'!A:BW`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [newRow] }
      });

      let insertedRow = null;
      try {
        const updatedRange = appendRes.data?.updates?.updatedRange || "";
        const m = updatedRange.match(/!A(\d+):/);
        if (m) insertedRow = Number(m[1]);
      } catch(e) {}

      console.log(`✅ Novo cadastro de entidade inserido na coluna A da planilha oficial "${targetSheetTitle}": ${data.nome} (${data.municipio}) | Linha: ${insertedRow || 'final'} | Localizador: ${codigoLocalizadorFinal}`);
      return res.json({
        sucesso: true,
        acao: "inserido",
        linha: insertedRow,
        codigoLocalizador: codigoLocalizadorFinal,
        dataHora: dataHoraFinal,
        usuarioEditor: usuarioFinal,
        mensagem: `Nova entidade "${data.nome}" cadastrada com sucesso!`,
        aba: targetSheetTitle
      });
    }
  } catch(error) {
    console.error("Erro ao salvar/atualizar entidade na planilha:", error);
    res.status(500).json({ erro: "Erro ao salvar na planilha: " + error.message });
  }
});

app.put("/api/contatos/:id", authMiddleware, async (req, res) => {
  try {
    const rawId = req.params.id;
    const rowNumber = Number(String(rawId).split("_")[0]);
    if (!rowNumber || rowNumber < 2 || rowNumber > 60) {
      return res.status(400).json({ erro: "Linha de municipio invalida. A planilha oficial possui 52 municipios nas linhas 2 a 53." });
    }

    const sheetTitle = await getContatosSheetTitle();
    const safeTitle = sheetTitle.replace(/'/g, "''");

    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: CONTATOS_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${rowNumber}:I${rowNumber}`
    });
    const existingRow = (existingRes.data.values && existingRes.data.values[0]) ? existingRes.data.values[0] : [];

    const body = req.body || {};
    const updatedRow = [
      body.municipio !== undefined && body.municipio !== '' ? body.municipio : (existingRow[0] || ''),
      body.nomePrefeito !== undefined ? body.nomePrefeito : (existingRow[1] || ''),
      body.celularPrefeito !== undefined ? body.celularPrefeito : (existingRow[2] || ''),
      body.nomeSecretario !== undefined ? body.nomeSecretario : (existingRow[3] || ''),
      body.celularSecretario !== undefined ? body.celularSecretario : (existingRow[4] || ''),
      body.email !== undefined ? body.email : (existingRow[5] || ''),
      body.observacoes !== undefined ? body.observacoes : (existingRow[6] || ''),
      body.qtdeEscolas !== undefined ? body.qtdeEscolas : (existingRow[7] || ''),
      body.qtdeAlunos !== undefined ? body.qtdeAlunos : (existingRow[8] || '')
    ];

    const range = `'${safeTitle}'!A${rowNumber}:I${rowNumber}`;
    await sheets.spreadsheets.values.update({
      spreadsheetId: CONTATOS_SPREADSHEET_ID,
      range,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [updatedRow] }
    });

    console.log(`[CONTATOS] Linha ${rowNumber} da planilha atualizada diretamente:`, updatedRow);
    res.json({
      sucesso: true,
      mensagem: `Linha ${rowNumber} atualizada com sucesso na planilha oficial.`,
      linha: rowNumber,
      dados: updatedRow
    });
  } catch (error) {
    console.error("Erro ao atualizar contato na planilha:", error);
    res.status(500).json({ erro: "Erro ao atualizar contato na planilha: " + error.message });
  }
});

app.delete("/api/contatos/:id", editorOnly, async (req, res) => {
  return res.status(403).json({ erro: "Nao e permitido excluir municipios. A planilha possui 52 municipios fixos (linhas 2 a 53)." });
});
async function garantirColunasAdicionais() {
  try {
    console.log("🔍 Verificando se as colunas adicionais ('Marca', 'CATEGORIA', 'TIPO', 'CAM', 'GAB', 'CC', 'EXECUTIVO') existem nas abas de processos...");
    const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const allSheets = response.data.sheets;
    const processSheets = allSheets.filter(s => s.properties.title !== 'Acessos' && s.properties.title.toLowerCase() !== 'escolas' && s.properties.title.toLowerCase() !== 'escola');

    for (const s of processSheets) {
      const tabName = s.properties.title;
      const sheetId = s.properties.sheetId;
      const safeTitle = tabName.replace(/'/g, "''");
      const headerRes = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${safeTitle}'!A1:ZZ1`
      });
      let headers = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : [];
      if (headers.length > 0) {
        const colunasParaGarantir = ["PREFIXO", "Marca", "CATEGORIA", "TIPO", "CAM", "GAB", "CC", "EXECUTIVO", "CNPJ", "ESCALA"];
        const toAdd = [];
        for (const col of colunasParaGarantir) {
          const hasCol = headers.some(h => (h || "").toLowerCase().trim() === col.toLowerCase());
          if (!hasCol) {
            toAdd.push(col);
          }
        }

        if (toAdd.length > 0) {
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId: SPREADSHEET_ID,
            requestBody: {
              requests: [
                {
                  appendDimension: {
                    sheetId: sheetId,
                    dimension: "COLUMNS",
                    length: toAdd.length
                  }
                }
              ]
            }
          });

          const startCol = headers.length + 1;
          const startLetter = columnToLetter(startCol);
          const endLetter = columnToLetter(startCol + toAdd.length - 1);
          const range = `'${safeTitle}'!${startLetter}1:${endLetter}1`;
          await sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: range,
            valueInputOption: "USER_ENTERED",
            requestBody: { values: [toAdd] }
          });
          console.log(`✅ Colunas [${toAdd.join(', ')}] adicionadas na aba: ${tabName} (${range})`);
          headers.push(...toAdd);
        }
      }
    }
  } catch (err) {
    console.error("❌ Erro ao garantir colunas adicionais:", err.message);
  }
}


// ============================================================
// GMAC - CONTROLE PROCESSUAL (Planilha SEDUC-GMAC)
// ============================================================
const GMAC_SPREADSHEET_ID = '1x4EYfevk59J02mxVpTgJtxAKTvvoWQWzukIciKvLfBU';

const GMAC_CONFIG = {
  'aee': {
    title: 'Equipamento - AEE',
    headerRow: 2,
    dataStartRow: 3,
    headers: ['Item', 'Municípios', 'Processos', 'Status', 'Contato', 'Documentos', 'IDs']
  },
  'onibus': {
    title: 'Doação do Ônibus Escolar',
    headerRow: 1,
    dataStartRow: 2,
    headers: ['Quant.', 'Placa', 'Municipio', 'Processo SEI', 'SITUACAO', 'TERMO ASS.PREF.', 'STATUS', 'CRLV']
  },
  'veiculos': {
    title: 'Doação Definitiva de Veículos',
    headerRow: 2,
    dataStartRow: 3,
    headers: ['Item', 'Municípios', 'Processos', 'Status', 'Contato']
  },
  'reordenamento': {
    title: 'Municipalização e Reordenamento',
    headerRow: 1,
    dataStartRow: 2,
    headers: ['Status', 'Processo SEI', 'Objeto', 'Municipio', 'Escola/Secretaria a ser atendida', 'Forma', 'Tipo Objeto', 'Valor', 'Autorização', 'Data Consulta', 'Observacões']
  },
  'cooperacao': {
    title: 'Termo de Cooperação',
    headerRow: 1,
    dataStartRow: 2,
    headers: ['Status', 'Processo SEI', 'Objeto', 'Municipio', 'Escola/Secretaria a ser atendida', 'Forma', 'Tipo Objeto', 'Autorização', 'Data Consulta', 'Observacões']
  }
};

app.get('/api/gmac/:modulo', async (req, res) => {
  try {
    const modKey = (req.params.modulo || '').toLowerCase();
    const cfg = GMAC_CONFIG[modKey];
    if (!cfg) return res.status(404).json({ erro: 'Módulo GMAC não encontrado.' });

    const safeTitle = cfg.title.replace(/'/g, "''");
    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${cfg.headerRow}:ZZ`
    });

    const values = result.data.values || [];
    if (values.length === 0) {
      return res.json({ modulo: modKey, title: cfg.title, headers: cfg.headers, rows: [] });
    }

    const rawHeaders = values[0] || [];
    const headers = cfg.headers.map((h, i) => (rawHeaders[i] && rawHeaders[i].trim()) ? rawHeaders[i].trim() : h);

    const rows = [];
    values.slice(1).forEach((row, idx) => {
      if (!row || row.length === 0 || row.every(c => !c || String(c).trim() === '')) return;
      const item = { _rowNumber: cfg.dataStartRow + idx, _modulo: modKey };
      headers.forEach((h, colIdx) => {
        item[h] = row[colIdx] !== undefined ? String(row[colIdx]).trim() : '';
      });
      rows.push(item);
    });

    res.json({ modulo: modKey, title: cfg.title, headers, rows });
  } catch(err) {
    console.error('Erro GET /api/gmac:', err);
    res.status(500).json({ erro: 'Erro ao carregar dados do GMAC: ' + err.message });
  }
});

app.post('/api/gmac/:modulo', editorOnly, async (req, res) => {
  try {
    const modKey = (req.params.modulo || '').toLowerCase();
    const cfg = GMAC_CONFIG[modKey];
    if (!cfg) return res.status(404).json({ erro: 'Módulo GMAC não encontrado.' });

    const safeTitle = cfg.title.replace(/'/g, "''");
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${cfg.headerRow}:ZZ${cfg.headerRow}`
    });
    const headers = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : cfg.headers;

    const newRow = headers.map(h => {
      const cleanH = (h || '').trim();
      if (req.body[cleanH] !== undefined) return req.body[cleanH];
      return (req.body[cleanH.toLowerCase()] !== undefined ? req.body[cleanH.toLowerCase()] : '');
    });

    await sheets.spreadsheets.values.append({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A:ZZ`,
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [newRow] }
    });

    res.json({ sucesso: true, mensagem: 'Registro GMAC inserido com sucesso.' });
  } catch(err) {
    console.error('Erro POST /api/gmac:', err);
    res.status(500).json({ erro: 'Erro ao inserir registro GMAC: ' + err.message });
  }
});

app.put('/api/gmac/:modulo/:rowNumber', editorOnly, async (req, res) => {
  try {
    const modKey = (req.params.modulo || '').toLowerCase();
    const rowNumber = Number(req.params.rowNumber);
    const cfg = GMAC_CONFIG[modKey];
    if (!cfg) return res.status(404).json({ erro: 'Módulo GMAC não encontrado.' });
    if (!rowNumber || rowNumber < cfg.dataStartRow) return res.status(400).json({ erro: 'Linha inválida.' });

    const safeTitle = cfg.title.replace(/'/g, "''");
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${cfg.headerRow}:ZZ${cfg.headerRow}`
    });
    const headers = (headerRes.data.values && headerRes.data.values[0]) ? headerRes.data.values[0] : cfg.headers;

    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${rowNumber}:ZZ${rowNumber}`
    });
    const existingRow = (existingRes.data.values && existingRes.data.values[0]) ? existingRes.data.values[0] : [];

    const updatedRow = headers.map((h, i) => {
      const cleanH = (h || '').trim();
      if (req.body[cleanH] !== undefined) return req.body[cleanH];
      if (req.body[cleanH.toLowerCase()] !== undefined) return req.body[cleanH.toLowerCase()];
      return existingRow[i] ?? '';
    });

    const lastCol = columnToLetter(headers.length);
    await sheets.spreadsheets.values.update({
      spreadsheetId: GMAC_SPREADSHEET_ID,
      range: `'${safeTitle}'!A${rowNumber}:${lastCol}${rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [updatedRow] }
    });

    res.json({ sucesso: true, mensagem: 'Registro GMAC atualizado com sucesso.' });
  } catch(err) {
    console.error('Erro PUT /api/gmac:', err);
    res.status(500).json({ erro: 'Erro ao atualizar registro GMAC: ' + err.message });
  }
});



// =========================================================================
// ENDPOINTS DE VALIDAÇÃO DOCUMENTAL (CHAVE NUMÉRICA DE 8 DÍGITOS - CAM/RO)
// Regra matemática oculta: D1..D6 (payload lógico INEP + Data/Hora + Matrícula + Nonce) + C1C2 (checksum primo mod 97)
// =========================================================================
const VALIDACOES_SHEET_ID = "1kOlpcEzduP_nCSvKo0DYNBnABYV_GWXBEN8Sfu1mCpI";
const VALIDACOES_TAB = "Validacoes";

function calcularDigitosVerificadores8(base6) {
  const digits = String(base6).padStart(6, "0").slice(-6).split("").map(Number);
  const pesos = [7, 13, 19, 23, 29, 31];
  let soma = 0;
  for (let i = 0; i < 6; i++) {
    soma += digits[i] * pesos[i];
  }
  const check = ((soma * 37) + 19) % 97;
  return String(check).padStart(2, "0");
}

function verificarRegraMatematicaChave8(chave) {
  const limpa = String(chave || "").replace(/\D/g, "");
  if (limpa.length !== 8) return false;
  const base6 = limpa.slice(0, 6);
  const dvInformado = limpa.slice(6, 8);
  const dvEsperado = calcularDigitosVerificadores8(base6);
  return dvInformado === dvEsperado;
}

function gerarChaveValidacao8Backend(inep, dataHoraStr, matricula) {
  const inepNum = parseInt(String(inep || "0").replace(/\D/g, "").slice(-8) || "0", 10) || 11000001;
  const matNum = parseInt(String(matricula || "0").replace(/\D/g, "").slice(-8) || "0", 10) || 100001;
  const tsDigits = String(dataHoraStr || "").replace(/\D/g, "");
  const tsNum = parseInt(tsDigits.slice(-9) || String(Date.now()).slice(-9), 10) || Date.now() % 1000000;
  const nonce = Math.floor(Math.random() * 90000) + 10000;

  // Cálculo lógico combinando INEP, Data/Hora da Emissão, Matrícula do Validador e Nonce único
  const mix = Math.abs((inepNum * 7919) + (tsNum * 104729) + (matNum * 3571) + (nonce * 9973)) % 1000000;
  const base6 = String(mix).padStart(6, "0");
  const dv2 = calcularDigitosVerificadores8(base6);
  return base6 + dv2;
}

async function garantirAbaValidacoes() {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: VALIDACOES_SHEET_ID });
  const exists = (meta.data.sheets || []).some(s => s.properties.title === VALIDACOES_TAB);
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: VALIDACOES_SHEET_ID,
      requestBody: {
        requests: [{
          addSheet: { properties: { title: VALIDACOES_TAB } }
        }]
      }
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId: VALIDACOES_SHEET_ID,
      range: `'${VALIDACOES_TAB}'!A1:I1`,
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [[
          "CHAVE_8_DIGITOS", "DATA_HORA_EMISSAO", "NOME_EMISSOR", "CARGO_EMISSOR",
          "MATRICULA_EMISSOR", "INEP_ENTIDADE", "NOME_ENTIDADE", "MUNICIPIO", "REGRA_VALIDA"
        ]]
      }
    });
  }
}

app.post("/api/validacoes", async (req, res) => {
  try {
    const body = req.body || {};
    const inep = String(body.inep || "").replace(/\D/g, "");
    const nomeEntidade = String(body.nomeEntidade || "").trim();
    const municipio = String(body.municipio || "").trim();
    const nomeEmissor = String(body.nomeEmissor || "").trim();
    const cargoEmissor = String(body.cargoEmissor || "").trim();
    const matriculaEmissor = String(body.matriculaEmissor || "").trim();
    const dataHoraEmissao = String(body.dataHoraEmissao || new Date().toLocaleString("pt-BR", { timeZone: "America/Porto_Velho" })).trim();

    let chave = String(body.chave || "").replace(/\D/g, "");
    if (!verificarRegraMatematicaChave8(chave)) {
      chave = gerarChaveValidacao8Backend(inep, dataHoraEmissao, matriculaEmissor);
    }

    await garantirAbaValidacoes();

    await sheets.spreadsheets.values.append({
      spreadsheetId: VALIDACOES_SHEET_ID,
      range: `'${VALIDACOES_TAB}'!A:I`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [[
          "'" + chave,
          dataHoraEmissao,
          nomeEmissor,
          cargoEmissor,
          matriculaEmissor,
          inep,
          nomeEntidade,
          municipio,
          "VALIDA_MOD97"
        ]]
      }
    });

    return res.json({ sucesso: true, chave, dataHoraEmissao });
  } catch (err) {
    console.error("[VALIDACOES] Erro ao registrar chave:", err);
    return res.status(500).json({ erro: "Erro ao registrar chave de validação." });
  }
});

app.get("/api/validacoes/:chave", async (req, res) => {
  try {
    const chave = String(req.params.chave || "").replace(/\D/g, "");
    if (chave.length !== 8) {
      return res.status(400).json({ valida: false, erro: "A chave de validação deve conter exatamente 8 números." });
    }

    // 1. Validação matemática oculta (rejeita instantaneamente chaves forjadas/inválidas)
    if (!verificarRegraMatematicaChave8(chave)) {
      return res.status(404).json({ valida: false, erro: "Chave inválida. O código numérico não passou na verificação matemática de autenticidade SEDUC/CAM." });
    }

    // 2. Consulta o registro emitido na aba Validacoes
    await garantirAbaValidacoes();
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId: VALIDACOES_SHEET_ID,
      range: `'${VALIDACOES_TAB}'!A:I`
    });
    const rows = resp.data.values || [];
    let match = null;
    for (let i = rows.length - 1; i >= 1; i--) {
      const r = rows[i] || [];
      const rowChave = String(r[0] || "").replace(/\D/g, "");
      if (rowChave === chave) {
        match = r;
        break;
      }
    }

    if (!match) {
      return res.status(404).json({ valida: false, erro: "Chave não localizada na base oficial de emissões SEDUC/CAM." });
    }

    return res.json({
      valida: true,
      chave,
      dataHoraEmissao: match[1] || "",
      nomeEmissor: match[2] || "",
      cargoEmissor: match[3] || "",
      matriculaEmissor: match[4] || "",
      inep: match[5] || "",
      nomeEntidade: match[6] || "",
      municipio: match[7] || ""
    });
  } catch (err) {
    console.error("[VALIDACOES] Erro ao consultar chave:", err);
    return res.status(500).json({ valida: false, erro: "Erro ao consultar validação documental." });
  }
});

app.listen(PORT, async () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  await garantirColunasAdicionais();
});
