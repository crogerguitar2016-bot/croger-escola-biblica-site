import { criarSessao, selecionar, mudar, confirmar, avancar } from './motor.mjs';

const el = id => document.getElementById(id);
const letras = ['A', 'B', 'C', 'D'];
const totalPerguntas = 30;
const totalLivrosAntigo = 39;
const nome = el('nome');
const certificado = el('certificado');
const solicitarCertificado = el('solicitar-certificado');
const formCertificado = el('form-certificado');
const imprimir = el('imprimir');
let livros = [];
let sessao = null;
let dataConclusao = null;

function livroValido(livro) {
  return typeof livro?.nome === 'string' && livro.nome.trim() !== '' &&
    Array.isArray(livro.perguntas) && livro.perguntas.length === totalPerguntas &&
    livro.perguntas.every(pergunta =>
      typeof pergunta?.pergunta === 'string' && letras.includes(pergunta.correta) &&
      typeof pergunta.dica === 'string' && typeof pergunta.resposta_correta === 'string' &&
      letras.every(letra => typeof pergunta.alternativas?.[letra] === 'string')
    );
}

function preencherLivros() {
  // O banco segue a ordem bíblica, com 39 livros do Antigo Testamento primeiro.
  const antigo = document.createElement('optgroup');
  antigo.label = 'Antigo Testamento';
  const novo = document.createElement('optgroup');
  novo.label = 'Novo Testamento';

  livros.forEach((livro, indice) => {
    const opcao = document.createElement('option');
    opcao.value = String(indice);
    opcao.textContent = livro.nome;
    const grupo = indice < totalLivrosAntigo ? antigo : novo;
    grupo.append(opcao);
  });
  el('livro').replaceChildren(antigo, novo);
}

function atualizarPlacar() {
  const respondidas = sessao.acertos + sessao.erros;
  el('progresso').value = respondidas;
  el('progresso-texto').textContent = `${respondidas} de ${totalPerguntas} respondidas`;
  el('placar').textContent = `Acertos: ${sessao.acertos} · Erros: ${sessao.erros}`;
}

function exibirPergunta() {
  const pergunta = sessao.livro.perguntas[sessao.indice];
  el('livro-atual').textContent = sessao.livro.nome;
  el('pergunta').textContent = `${sessao.indice + 1}. ${pergunta.pergunta}`;
  el('campo-alternativas').disabled = false;
  el('decisao').hidden = true;
  el('avancar').hidden = true;
  el('retorno-resposta').textContent = '';

  const opcoes = letras.map(letra => {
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

function avisarAoSair(evento) {
  evento.preventDefault();
  evento.returnValue = true;
}

function podeEmitirCertificado() {
  return Boolean(sessao?.concluida && dataConclusao && sessao.acertos + sessao.erros === totalPerguntas);
}

function apagarCertificado() {
  certificado.hidden = true;
  imprimir.hidden = true;
  solicitarCertificado.hidden = true;
  solicitarCertificado.setAttribute('aria-expanded', 'false');
  formCertificado.hidden = true;
  nome.value = '';
  nome.setCustomValidity('');
  el('certificado-nome').textContent = '';
  el('certificado-livro').textContent = '';
  el('certificado-acertos').textContent = '';
  el('certificado-data').textContent = '';
  el('certificado-data').removeAttribute('datetime');
}

el('form-livro').addEventListener('submit', evento => {
  evento.preventDefault();
  if (sessao || el('livro').value === '') return;
  const livro = livros[Number(el('livro').value)];
  if (!livro) return;

  sessao = criarSessao(livro);
  window.addEventListener('beforeunload', avisarAoSair);
  el('escolha').hidden = true;
  el('jogo').hidden = false;
  exibirPergunta();
});

el('alternativas').addEventListener('change', evento => {
  const entrada = evento.target;
  if (!sessao || sessao.concluida || sessao.confirmada || !entrada.checked) return;
  selecionar(sessao, entrada.value);
  el('retorno-resposta').textContent = '';
  el('decisao').hidden = false;
});

el('mudar').addEventListener('click', () => {
  if (!sessao || sessao.concluida || sessao.confirmada || sessao.selecionada === null) return;
  mudar(sessao);
  const escolhida = el('alternativas').querySelector('input:checked');
  if (escolhida) escolhida.checked = false;
  el('decisao').hidden = true;
  el('alternativas').querySelector('input').focus();
  el('retorno-resposta').textContent = 'Escolha outra alternativa.';
});

el('confirmar').addEventListener('click', () => {
  if (!sessao || sessao.concluida || sessao.confirmada || sessao.selecionada === null) return;
  const { acertou } = confirmar(sessao);
  const pergunta = sessao.livro.perguntas[sessao.indice];
  el('campo-alternativas').disabled = true;
  el('decisao').hidden = true;
  const mensagem = acertou ? 'Você acertou!' : 'Você errou.';
  el('retorno-resposta').textContent = `${mensagem}\nResposta correta: ${pergunta.correta}. ${pergunta.resposta_correta}\nDica: ${pergunta.dica}`;
  atualizarPlacar();

  const botao = el('avancar');
  botao.textContent = sessao.indice + 1 === totalPerguntas ? 'Concluir livro' : 'Próxima pergunta';
  botao.hidden = false;
  botao.focus();
});

el('avancar').addEventListener('click', () => {
  if (!sessao || sessao.concluida || !sessao.confirmada) return;
  if (avancar(sessao)) {
    exibirPergunta();
    return;
  }

  dataConclusao = new Date();
  el('jogo').hidden = true;
  el('resultado').textContent = `${sessao.livro.nome} · ${totalPerguntas} perguntas respondidas · Acertos: ${sessao.acertos} · Erros: ${sessao.erros}`;
  solicitarCertificado.hidden = !podeEmitirCertificado();
  el('fim').hidden = false;
  el('titulo-fim').focus();
});

solicitarCertificado.addEventListener('click', () => {
  if (!podeEmitirCertificado()) return;
  formCertificado.hidden = false;
  solicitarCertificado.setAttribute('aria-expanded', 'true');
  nome.focus();
});

nome.addEventListener('input', () => nome.setCustomValidity(''));

formCertificado.addEventListener('submit', evento => {
  evento.preventDefault();
  if (!podeEmitirCertificado() || formCertificado.hidden) return;
  const participante = nome.value.trim();
  if (!participante) {
    nome.setCustomValidity('Informe o nome para emitir o certificado.');
    nome.reportValidity();
    return;
  }

  el('certificado-nome').textContent = participante;
  el('certificado-livro').textContent = `Concluiu as ${totalPerguntas} questões do livro ${sessao.livro.nome}.`;
  el('certificado-acertos').textContent = `${sessao.acertos}/${totalPerguntas}`;
  const data = el('certificado-data');
  data.textContent = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(dataConclusao);
  const ano = dataConclusao.getFullYear();
  const mes = String(dataConclusao.getMonth() + 1).padStart(2, '0');
  const dia = String(dataConclusao.getDate()).padStart(2, '0');
  data.dateTime = `${ano}-${mes}-${dia}`;
  nome.value = '';
  formCertificado.hidden = true;
  solicitarCertificado.setAttribute('aria-expanded', 'false');
  certificado.hidden = false;
  imprimir.hidden = false;
  el('titulo-certificado').focus();
});

imprimir.addEventListener('click', () => {
  if (podeEmitirCertificado() && !certificado.hidden) window.print();
});

el('novo-livro').addEventListener('click', () => {
  apagarCertificado();
  sessao = null;
  dataConclusao = null;
  window.removeEventListener('beforeunload', avisarAoSair);
  el('fim').hidden = true;
  el('escolha').hidden = false;
  el('titulo-escolha').focus();
});

async function carregarBanco() {
  try {
    const resposta = await fetch('./quiz_biblico.json', { cache: 'no-store', credentials: 'omit', redirect: 'error' });
    if (!resposta.ok) throw new Error('Falha ao carregar o arquivo.');
    const banco = await resposta.json();
    if (!Array.isArray(banco?.livros) || banco.livros.length !== 66 || !banco.livros.every(livroValido)) {
      throw new Error('O banco deve conter 66 livros, cada um com 30 perguntas válidas.');
    }
    livros = banco.livros;
    preencherLivros();
    el('carregamento').hidden = true;
    el('escolha').hidden = false;
  } catch {
    el('carregamento').textContent = 'Não foi possível carregar o quiz. Abra a página por um servidor HTTP e confira se quiz_biblico.json está na mesma pasta e contém os 66 livros com 30 perguntas cada.';
  }
}

carregarBanco();
