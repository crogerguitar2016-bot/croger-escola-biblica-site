import { selecionar, mudar } from './motor.mjs';
import * as selosOriginais from './selos.mjs';
import { criarCatalogo, criarEstado, decodificar, serializar, registrar, dataLocal, sequencias, criarGravacao, LIMITE_BACKUP, LETRAS } from './estado.mjs';

const el = id => document.getElementById(id);
const paineis = ['menu', 'escolha', 'jogo', 'meu-progresso', 'conquistas', 'fim'];
const nome = el('nome');
const estudante = el('estudante');
const certificado = el('certificado');
const solicitar = el('solicitar-certificado');
const formulario = el('form-certificado');
const imprimir = el('imprimir');
const gravacao = criarGravacao(mensagem => {
  el('storage-status').textContent = mensagem;
  el('save-local').checked = gravacao.ativa;
});
let catalogo;
let selos;
let estado;
let sessao = null;
let aguardandoAvanco = false;
let livroCertificado = null;

function lerSelos(livros) {
  const normalizar = texto => texto.normalize('NFC').trim().toLocaleLowerCase('pt-BR');
  const textoSelo = valor => typeof valor === 'string' ? valor : valor?.selo ?? valor?.titulo ?? valor?.nome;
  const fontes = [...Object.values(selosOriginais), ...Object.values(selosOriginais.default ?? {})];
  for (const fonte of fontes) {
    let valores;
    if (Array.isArray(fonte) && fonte.length === livros.length) {
      const pares = fonte.map(item => Array.isArray(item) ? item : [item?.livro, item]);
      valores = pares.every(([livro]) => typeof livro === 'string')
        ? livros.map(livro => textoSelo(pares.find(([nomeLivro]) => normalizar(nomeLivro) === normalizar(livro.nome))?.[1]))
        : fonte.map(textoSelo);
    } else if (fonte && typeof fonte === 'object') {
      const entradas = fonte instanceof Map ? [...fonte] : Object.entries(fonte);
      const mapa = new Map(entradas.filter(([chave]) => typeof chave === 'string').map(([chave, valor]) => [normalizar(chave), textoSelo(valor)]));
      valores = livros.map(livro => mapa.get(normalizar(livro.nome)) ?? mapa.get(normalizar(livro.id)));
    } else if (typeof fonte === 'function') {
      try {
        valores = livros.map(livro => textoSelo(fonte(livro.nome)));
      } catch {
        continue;
      }
    }
    if (valores?.every(valor => typeof valor === 'string' && valor.trim().length > 0)) {
      return new Map(livros.map((livro, indice) => [livro.id, valores[indice]]));
    }
  }
  return null;
}

function preencherLivros() {
  const antigo = document.createElement('optgroup');
  antigo.label = 'Antigo Testamento';
  const novo = document.createElement('optgroup');
  novo.label = 'Novo Testamento';
  catalogo.livros.forEach((livro, indice) => {
    const opcao = document.createElement('option');
    opcao.value = String(indice);
    opcao.textContent = livro.nome;
    (indice < 39 ? antigo : novo).append(opcao);
  });
  el('livro').replaceChildren(antigo, novo);
}

function limparCertificado() {
  livroCertificado = null;
  certificado.hidden = imprimir.hidden = solicitar.hidden = formulario.hidden = true;
  solicitar.setAttribute('aria-expanded', 'false');
  nome.value = '';
  nome.setCustomValidity('');
  for (const id of ['certificado-nome', 'certificado-livro', 'certificado-selo', 'certificado-estrelas', 'certificado-acertos', 'certificado-data']) {
    el(id).textContent = '';
  }
  el('certificado-data').removeAttribute('datetime');
}

function mostrar(painel, foco) {
  limparCertificado();
  for (const id of paineis) el(id).hidden = id !== painel;
  if (foco) el(foco).focus();
}

function menu(mensagem = '', inicial = false) {
  if (sessao && !sessao.motor.concluida && !sessao.motor.confirmada && sessao.motor.selecionada !== null) {
    mudar(sessao.motor);
  }
  sessao = null;
  aguardandoAvanco = false;
  estudante.value = estado.nome;
  el('save-local').checked = gravacao.ativa;
  mostrar('menu', inicial ? null : 'titulo-menu');
  el('menu-status').textContent = mensagem;
}

function salvar() {
  if (gravacao.ativa) gravacao.salvar(serializar(estado));
}

function textoData(data) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${data}T00:00:00Z`));
}

function estrelas(acertos) {
  if (acertos >= 29) return 3;
  if (acertos >= 24) return 2;
  if (acertos >= 18) return 1;
  return 0;
}

function atualizarPlacar() {
  const { acertos, erros, livro } = sessao.motor;
  const respondidas = acertos + erros;
  el('progresso').max = livro.perguntas.length;
  el('progresso').value = respondidas;
  el('progresso-texto').textContent = `${respondidas} de ${livro.perguntas.length} respondidas`;
  el('placar').textContent = `Acertos: ${acertos} · Erros: ${erros}`;
}

function exibirPergunta() {
  const motor = sessao.motor;
  const pergunta = motor.livro.perguntas[motor.indice];
  aguardandoAvanco = false;
  el('livro-atual').textContent = motor.livro.nome;
  el('pergunta').textContent = `${motor.indice + 1}. ${pergunta.pergunta}`;
  el('question-key').textContent = pergunta.chave;
  el('texto-dica').textContent = pergunta.dica;
  el('dica').open = false;
  el('campo-alternativas').disabled = false;
  el('decisao').hidden = el('avancar').hidden = true;
  el('retorno-resposta').textContent = '';
  const opcoes = LETRAS.map(letra => {
    const rotulo = document.createElement('label');
    rotulo.className = 'alternativa';
    const entrada = document.createElement('input');
    entrada.type = 'radio';
    entrada.name = 'alternativa';
    entrada.value = letra;
    entrada.dataset.testid = `answer-${letra}`;
    const texto = document.createElement('span');
    texto.textContent = `${letra}. ${pergunta.alternativas[letra]}`;
    rotulo.append(entrada, texto);
    return rotulo;
  });
  el('alternativas').replaceChildren(...opcoes);
  atualizarPlacar();
  el('pergunta').focus();
}

function abrirSessao(novaSessao) {
  sessao = novaSessao;
  mostrar('jogo');
  exibirPergunta();
}

function iniciarLivro(livro) {
  registrar(estado, catalogo, ['livro', livro.id]);
  salvar();
  abrirSessao(estado.livro);
}

function exibirResultado(titulo, mensagem, id = null) {
  mostrar('fim');
  livroCertificado = id;
  el('titulo-fim').textContent = titulo;
  el('resultado').textContent = mensagem;
  solicitar.hidden = id === null;
  el('aviso-certificado').hidden = id === null;
  el('novo-livro').hidden = id === null;
  el('titulo-fim').focus();
}

function resultadoLivro(id, tentativa) {
  const livro = catalogo.porLivro.get(id);
  const melhor = estado.concluidos.get(id);
  const resultado = tentativa === undefined ? `Melhor resultado: ${melhor.acertos}/30` : `Acertos: ${tentativa}/30 · Erros: ${30 - tentativa}`;
  const selo = selos?.get(id);
  exibirResultado('Livro concluído', `${livro.nome} · 30 perguntas respondidas · ${resultado} · ${estrelas(tentativa ?? melhor.acertos)}/3 estrelas${selo ? ` · ${selo}` : ''}`, id);
}

function resultadoDesafio(data) {
  const acertos = estado.desafios.get(data);
  exibirResultado('Desafio diário concluído', `${textoData(data)} · Acertos: ${acertos}/10 · Erros: ${10 - acertos} · Aproveitamento: ${acertos * 10}%`);
}

el('menu-home').addEventListener('click', () => menu());
el('menu-books').addEventListener('click', () => mostrar('escolha', 'titulo-escolha'));
el('novo-livro').addEventListener('click', () => mostrar('escolha', 'titulo-escolha'));
el('menu-continue').addEventListener('click', () => {
  if (estado.livro && !estado.livro.motor.concluida) {
    if (estado.ativa !== estado.livro) {
      registrar(estado, catalogo, ['retomar']);
      salvar();
    }
    abrirSessao(estado.livro);
    return;
  }
  const livros = catalogo.livros;
  const atual = estado.livro ? livros.indexOf(catalogo.porLivro.get(estado.livro.id)) : -1;
  const ordem = [...livros.slice(atual + 1), ...livros.slice(0, atual + 1)];
  const livro = ordem.find(item => !estado.concluidos.has(item.id));
  if (livro) iniciarLivro(livro);
  else menu('Você já concluiu os 66 livros.');
});
el('form-livro').addEventListener('submit', evento => {
  evento.preventDefault();
  if (el('escolha').hidden || el('livro').value === '') return;
  const livro = catalogo.livros[Number(el('livro').value)];
  if (livro) iniciarLivro(livro);
});
el('menu-review').addEventListener('click', () => {
  if (!estado.pendentes.size) {
    menu('Você não possui perguntas pendentes para revisar.');
    return;
  }
  registrar(estado, catalogo, ['revisao']);
  salvar();
  abrirSessao(estado.revisao);
});
el('menu-daily').addEventListener('click', () => {
  const hoje = dataLocal();
  if (estado.desafios.has(hoje)) {
    resultadoDesafio(hoje);
    return;
  }
  registrar(estado, catalogo, ['desafio', hoje]);
  salvar();
  abrirSessao(estado.diarios.get(hoje));
});

el('alternativas').addEventListener('change', evento => {
  const entrada = evento.target;
  if (el('jogo').hidden || !sessao || aguardandoAvanco || !entrada.checked || !LETRAS.includes(entrada.value)) return;
  selecionar(sessao.motor, entrada.value);
  el('retorno-resposta').textContent = '';
  el('decisao').hidden = false;
});
el('mudar').addEventListener('click', () => {
  if (el('jogo').hidden || !sessao || aguardandoAvanco || sessao.motor.selecionada === null) return;
  mudar(sessao.motor);
  const marcada = el('alternativas').querySelector('input:checked');
  if (marcada) marcada.checked = false;
  el('decisao').hidden = true;
  el('alternativas').querySelector('input').focus();
  el('retorno-resposta').textContent = 'Escolha outra alternativa.';
});
el('confirmar').addEventListener('click', () => {
  if (el('jogo').hidden || !sessao || aguardandoAvanco || sessao.motor.selecionada === null) return;
  const motor = sessao.motor;
  const pergunta = motor.livro.perguntas[motor.indice];
  aguardandoAvanco = true;
  const { acertou, primeiro } = registrar(estado, catalogo, ['resposta', motor.selecionada, dataLocal()]);
  salvar();
  el('campo-alternativas').disabled = true;
  el('decisao').hidden = true;
  const mensagem = acertou ? 'Você acertou!' : 'Você errou.';
  const premio = primeiro ? ' +10 XP · +1 moeda' : '';
  el('retorno-resposta').textContent = `${mensagem}${premio}\nResposta correta: ${pergunta.correta}. ${pergunta.resposta_correta}\nDica: ${pergunta.dica}`;
  atualizarPlacar();
  const botao = el('avancar');
  botao.textContent = motor.concluida ? (sessao.modo === 'livro' ? 'Concluir livro' : 'Ver resultado') : 'Próxima pergunta';
  botao.hidden = false;
  botao.focus();
});
el('avancar').addEventListener('click', () => {
  if (el('jogo').hidden || !sessao || !aguardandoAvanco) return;
  aguardandoAvanco = false;
  salvar();
  const { motor, modo, id } = sessao;
  if (!motor.concluida) exibirPergunta();
  else if (modo === 'livro') resultadoLivro(id, motor.acertos);
  else if (modo === 'desafio') resultadoDesafio(id);
  else exibirResultado('Revisão concluída', `Acertos: ${motor.acertos} · Erros: ${motor.erros} · Perguntas ainda pendentes: ${estado.pendentes.size}`);
});

el('menu-progress').addEventListener('click', () => {
  const aprendidas = estado.aprendidas.size;
  const estudo = sequencias(estado.dias);
  const valores = {
    'progress-xp': aprendidas * 10,
    'progress-coins': aprendidas,
    'progress-learned': `${aprendidas}/1980`,
    'progress-pending': estado.pendentes.size,
    'progress-books': `${estado.concluidos.size}/66`,
    'total-acertos': estado.acertos,
    'total-erros': estado.erros,
    'dias-estudados': estado.dias.size,
    'ultimo-estudo': estudo.ultimo ? textoData(estudo.ultimo) : '—',
    'sequencia-atual': `${estudo.atual} dia(s)`,
    'maior-sequencia': `${estudo.maior} dia(s)`,
    'desafios-concluidos': estado.desafios.size
  };
  for (const [id, valor] of Object.entries(valores)) el(id).textContent = valor;
  mostrar('meu-progresso', 'titulo-progresso');
});
el('menu-achievements').addEventListener('click', () => {
  const { maior } = sequencias(estado.dias);
  el('marcos').replaceChildren(...[1, 2, 7, 30].map(dias => {
    const item = document.createElement('li');
    item.textContent = `${dias} dia(s) consecutivo(s) · ${maior >= dias ? 'Alcançado' : 'Pendente'}`;
    return item;
  }));
  el('lista-conquistas').replaceChildren(...catalogo.livros.map((livro, indice) => {
    const item = document.createElement('li');
    const botao = document.createElement('button');
    const melhor = estado.concluidos.get(livro.id);
    const selo = selos?.get(livro.id);
    botao.type = 'button';
    botao.dataset.testid = `achievement-${indice + 1}`;
    botao.disabled = !melhor;
    botao.textContent = melhor
      ? `${livro.nome}${selo ? ` · ${selo}` : ''} · ${estrelas(melhor.acertos)}/3 estrelas · Melhor: ${melhor.acertos}/30`
      : `${livro.nome} · Pendente`;
    botao.addEventListener('click', () => resultadoLivro(livro.id));
    item.append(botao);
    return item;
  }));
  mostrar('conquistas', 'titulo-conquistas');
});

solicitar.addEventListener('click', () => {
  if (!estado.concluidos.has(livroCertificado)) return;
  nome.value = estado.nome;
  formulario.hidden = false;
  solicitar.setAttribute('aria-expanded', 'true');
  nome.focus();
});
nome.addEventListener('input', () => nome.setCustomValidity(''));
formulario.addEventListener('submit', evento => {
  evento.preventDefault();
  const resultado = estado.concluidos.get(livroCertificado);
  if (!resultado || formulario.hidden) return;
  const participante = nome.value.trim();
  if (!participante) {
    nome.setCustomValidity('Informe o nome para emitir o certificado.');
    nome.reportValidity();
    return;
  }
  const livro = catalogo.porLivro.get(livroCertificado);
  el('certificado-nome').textContent = participante;
  el('certificado-livro').textContent = `Concluiu as 30 questões do livro ${livro.nome}.`;
  el('certificado-selo').textContent = selos?.get(livro.id) ?? 'Selo indisponível';
  el('certificado-estrelas').textContent = `Estrelas: ${estrelas(resultado.acertos)}/3`;
  el('certificado-acertos').textContent = `${resultado.acertos}/30`;
  el('certificado-data').textContent = textoData(resultado.data);
  el('certificado-data').dateTime = resultado.data;
  nome.value = '';
  formulario.hidden = true;
  solicitar.setAttribute('aria-expanded', 'false');
  certificado.hidden = imprimir.hidden = false;
  el('titulo-certificado').focus();
});
imprimir.addEventListener('click', () => {
  if (!certificado.hidden && estado.concluidos.has(livroCertificado)) window.print();
});

estudante.addEventListener('input', () => {
  estado.nome = estudante.value.trim().replace(/\s+/gu, ' ').slice(0, 40);
  salvar();
});
el('save-local').addEventListener('change', evento => {
  if (evento.target.checked) {
    gravacao.salvar(serializar(estado));
  } else if (window.confirm('Desativar a gravação e apagar a cópia local do KISS? O progresso atual ficará apenas em memória.')) {
    gravacao.remover();
  }
  evento.target.checked = gravacao.ativa;
});
el('reset-local').addEventListener('click', () => {
  if (!window.confirm('Apagar todo o progresso do KISS, incluindo o nome e a cópia deste navegador?')) return;
  const removeu = gravacao.remover();
  estado = criarEstado();
  sessao = null;
  el('backup-status').textContent = '';
  menu(removeu ? 'Progresso apagado.' : 'Progresso em memória apagado. A cópia local pode continuar no navegador.');
});
el('backup-export').addEventListener('click', () => {
  const arquivo = new Blob([serializar(estado)], { type: 'application/json' });
  if (arquivo.size > LIMITE_BACKUP) {
    el('backup-status').textContent = 'O histórico ultrapassa 512 KiB, o limite de importação desta versão.';
    return;
  }
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  link.download = `croger-kiss-${dataLocal()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  el('backup-status').textContent = 'Download solicitado. O arquivo pode conter dados pessoais.';
});
el('backup-import').addEventListener('change', async evento => {
  const input = evento.currentTarget;
  const arquivo = input.files[0];
  if (!arquivo) return;
  const status = el('backup-status');
  input.disabled = true;
  try {
    if (arquivo.size > LIMITE_BACKUP) throw new Error('O arquivo excede 512 KiB.');
    const texto = new TextDecoder('utf-8', { fatal: true }).decode(await arquivo.arrayBuffer());
    const novoEstado = decodificar(texto, catalogo);
    if (!window.confirm('Substituir o progresso atual pelo backup e autorizar a gravação local dos dados importados, incluindo o nome, se houver?')) {
      status.textContent = 'Importação cancelada.';
      return;
    }
    estado = novoEstado;
    sessao = null;
    const gravado = gravacao.salvar(serializar(estado));
    menu();
    status.textContent = gravado ? 'Progresso importado e gravado neste navegador.' : 'Progresso importado para a memória. A gravação local falhou.';
  } catch {
    status.textContent = 'Importacao rejeitada';
  } finally {
    input.value = '';
    input.disabled = false;
  }
});

async function carregar() {
  try {
    const resposta = await fetch('./quiz_biblico.json', { cache: 'no-store', credentials: 'omit', redirect: 'error' });
    if (!resposta.ok) throw new Error('Banco indisponível.');
    catalogo = criarCatalogo(await resposta.json());
    selos = lerSelos(catalogo.livros);
    estado = gravacao.restaurar(texto => decodificar(texto, catalogo)) ?? criarEstado();
    preencherLivros();
    el('carregamento').hidden = true;
    el('menu-home').hidden = false;
    menu(selos ? '' : 'Os selos originais não puderam ser carregados.', true);
    el('escolha').hidden = gravacao.ativa;
  } catch {
    el('carregamento').textContent = 'Não foi possível carregar o quiz. Abra a página por um servidor HTTP com o banco local de 66 livros e 30 perguntas por livro.';
  }
}

carregar();
