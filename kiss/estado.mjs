import { criarSessao, selecionar, confirmar, avancar } from './motor.mjs';

export const LETRAS = Object.freeze(['A', 'B', 'C', 'D']);
export const LIMITE_BACKUP = 512 * 1024;
const CHAVE = 'croger.kiss.v1';
const FORMATO = 'CROGER_KISS_V1';
const VERSAO = 1;
const DIA_MS = 86400000;

function exigir(condicao) {
  if (!condicao) throw new Error('Dados do KISS inválidos.');
}

function identificador(valor) {
  exigir((typeof valor === 'string' && valor.trim().length > 0) || Number.isSafeInteger(valor));
  return String(valor);
}

export function criarCatalogo(banco) {
  exigir(Array.isArray(banco?.livros) && banco.livros.length === 66);
  const porLivro = new Map();
  const perguntas = new Map();
  const livros = banco.livros.map(origem => {
    exigir(typeof origem?.nome === 'string' && origem.nome.trim() && origem.perguntas?.length === 30 && Array.isArray(origem.perguntas));
    const id = identificador(origem.id ?? origem.nome);
    exigir(!porLivro.has(id));
    const livro = { id, nome: origem.nome, perguntas: [] };
    porLivro.set(id, livro);
    livro.perguntas = origem.perguntas.map((pergunta, indice) => {
      exigir(typeof pergunta?.pergunta === 'string' && LETRAS.includes(pergunta.correta) &&
        typeof pergunta.dica === 'string' && typeof pergunta.resposta_correta === 'string' &&
        LETRAS.every(letra => typeof pergunta.alternativas?.[letra] === 'string'));
      const numero = identificador(pergunta.id ?? pergunta.numero ?? indice + 1);
      const chave = `${encodeURIComponent(id)}/${encodeURIComponent(numero)}`;
      exigir(!perguntas.has(chave));
      const item = { ...pergunta, chave };
      perguntas.set(chave, item);
      return item;
    });
    return livro;
  });
  return { livros, porLivro, perguntas };
}

export function dataLocal(data = new Date()) {
  const ano = String(data.getFullYear()).padStart(4, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function diaValido(dia) {
  if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(dia)) return false;
  const data = new Date(`${dia}T00:00:00Z`);
  return Number.isFinite(data.valueOf()) && data.toISOString().slice(0, 10) === dia;
}

function numeroDia(dia) {
  return Date.parse(`${dia}T00:00:00Z`) / DIA_MS;
}

export function sequencias(dias, hoje = dataLocal()) {
  const ordenados = [...dias].sort();
  let anterior = -Infinity;
  let corrida = 0;
  let maior = 0;
  let atual = 0;
  const referencia = numeroDia(hoje);
  for (const data of ordenados) {
    const dia = numeroDia(data);
    corrida = dia === anterior + 1 ? corrida + 1 : 1;
    maior = Math.max(maior, corrida);
    if (dia === referencia || dia === referencia - 1) atual = corrida;
    anterior = dia;
  }
  return { maior, atual, ultimo: ordenados.at(-1) };
}

function perguntasDoDia(catalogo, dia) {
  let semente = 2166136261;
  for (const caractere of dia) semente = Math.imul(semente ^ caractere.charCodeAt(0), 16777619);
  const lista = [...catalogo.perguntas.values()];
  for (let indice = 0; indice < 10; indice += 1) {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
    const troca = indice + Math.floor((semente / 4294967296) * (lista.length - indice));
    [lista[indice], lista[troca]] = [lista[troca], lista[indice]];
  }
  return lista.slice(0, 10);
}

export function criarEstado() {
  return {
    nome: '', eventos: [], livro: null, revisao: null, ativa: null,
    diarios: new Map(), desafios: new Map(), concluidos: new Map(),
    aprendidas: new Set(), pendentes: new Set(), dias: new Set(), acertos: 0, erros: 0
  };
}

function novaSessao(modo, id, livro) {
  return { modo, id, motor: criarSessao(livro) };
}

function aplicarResposta(estado, letra, dia) {
  exigir(LETRAS.includes(letra) && diaValido(dia));
  const sessao = estado.ativa;
  exigir(sessao && !sessao.motor.concluida);
  const { motor, modo, id } = sessao;
  const { chave } = motor.livro.perguntas[motor.indice];
  selecionar(motor, letra);
  const { acertou } = confirmar(motor);
  const primeiro = acertou && !estado.aprendidas.has(chave);
  if (acertou) {
    estado.acertos += 1;
    estado.aprendidas.add(chave);
    estado.pendentes.delete(chave);
  } else {
    estado.erros += 1;
    estado.pendentes.add(chave);
  }
  estado.dias.add(dia);
  avancar(motor);
  if (motor.concluida && modo === 'livro') {
    const melhor = estado.concluidos.get(id);
    if (!melhor || motor.acertos > melhor.acertos) {
      estado.concluidos.set(id, { acertos: motor.acertos, data: dia });
    }
  }
  if (motor.concluida && modo === 'desafio') estado.desafios.set(id, motor.acertos);
  return { acertou, primeiro };
}

function aplicar(estado, catalogo, evento) {
  exigir(Array.isArray(evento));
  const [tipo, id, dia] = evento;
  switch (tipo) {
    case 'livro': {
      exigir(evento.length === 2 && catalogo.porLivro.has(id));
      estado.ativa = estado.livro = novaSessao('livro', id, catalogo.porLivro.get(id));
      return;
    }
    case 'retomar': {
      exigir(evento.length === 1 && estado.livro && !estado.livro.motor.concluida);
      estado.ativa = estado.livro;
      return;
    }
    case 'revisao': {
      exigir(evento.length === 1 && estado.pendentes.size > 0);
      const perguntas = [...catalogo.perguntas.values()].filter(pergunta => estado.pendentes.has(pergunta.chave));
      estado.ativa = estado.revisao = novaSessao('revisao', null, { nome: 'Perguntas que errei', perguntas });
      return;
    }
    case 'desafio': {
      exigir(evento.length === 2 && diaValido(id) && !estado.desafios.has(id));
      if (!estado.diarios.has(id)) {
        const perguntas = perguntasDoDia(catalogo, id);
        estado.diarios.set(id, novaSessao('desafio', id, { nome: 'Desafio diário', perguntas }));
      }
      estado.ativa = estado.diarios.get(id);
      return;
    }
    case 'resposta': {
      exigir(evento.length === 3);
      return aplicarResposta(estado, id, dia);
    }
    default:
      throw new Error('Evento desconhecido.');
  }
}

export function registrar(estado, catalogo, evento) {
  const resultado = aplicar(estado, catalogo, evento);
  estado.eventos.push(evento);
  return resultado;
}

export function serializar(estado) {
  return JSON.stringify({ formato: FORMATO, versao: VERSAO, nome: estado.nome, eventos: estado.eventos });
}

export function decodificar(texto, catalogo) {
  const dados = JSON.parse(texto);
  exigir(dados && typeof dados === 'object' && !Array.isArray(dados));
  const campos = Object.keys(dados);
  exigir(campos.length === 4 && ['formato', 'versao', 'nome', 'eventos'].every(campo => campos.includes(campo)));
  exigir(dados.formato === FORMATO && dados.versao === VERSAO &&
    typeof dados.nome === 'string' && dados.nome.length <= 40 &&
    dados.nome === dados.nome.trim().replace(/\s+/gu, ' ') && Array.isArray(dados.eventos));
  const estado = criarEstado();
  estado.nome = dados.nome;
  for (const evento of dados.eventos) registrar(estado, catalogo, evento);
  return estado;
}

export function criarGravacao(informar) {
  let ativa = false;
  let anterior;
  return {
    get ativa() { return ativa; },
    restaurar(decodificarEstado) {
      try {
        anterior = window.localStorage.getItem(CHAVE);
      } catch {
        informar('Armazenamento indisponível. O progresso ficará em memória.');
        return null;
      }
      if (anterior === null) return null;
      try {
        const estado = decodificarEstado(anterior);
        ativa = true;
        informar('Progresso local restaurado. Use Continuar jornada para retomar.');
        return estado;
      } catch {
        informar('A cópia local é inválida. O KISS abriu em memória. Você pode recuperar o progresso com um backup válido.');
        return null;
      }
    },
    salvar(texto) {
      try {
        const armazenamento = window.localStorage;
        const atual = armazenamento.getItem(CHAVE);
        if (ativa && atual !== anterior) {
          ativa = false;
          informar('A cópia local foi alterada em outra aba. O progresso desta aba ficará em memória.');
          return false;
        }
        armazenamento.setItem(CHAVE, texto);
        anterior = texto;
        const estavaAtiva = ativa;
        ativa = true;
        if (!estavaAtiva) informar('Gravação local ativa neste navegador.');
        return true;
      } catch {
        ativa = false;
        informar('Falha na gravação local. O progresso atual ficará em memória. Uma cópia anterior pode continuar no navegador.');
        return false;
      }
    },
    remover() {
      try {
        window.localStorage.removeItem(CHAVE);
        anterior = null;
        ativa = false;
        informar('Gravação local desativada.');
        return true;
      } catch {
        ativa = false;
        informar('Não foi possível remover a cópia local. O progresso atual ficará em memória.');
        return false;
      }
    }
  };
}
