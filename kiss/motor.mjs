const letras = new Set(['A', 'B', 'C', 'D']);

export function criarSessao(livro) {
  if (!Array.isArray(livro?.perguntas) || livro.perguntas.length === 0) {
    throw new Error('O livro precisa ter perguntas.');
  }

  return {
    livro,
    indice: 0,
    acertos: 0,
    erros: 0,
    selecionada: null,
    confirmada: false,
    concluida: false
  };
}

function perguntaAtiva(s) {
  if (s.concluida) throw new Error('O livro já foi concluído.');
  const pergunta = s.livro.perguntas[s.indice];
  if (!pergunta) throw new Error('Não há pergunta ativa.');
  return pergunta;
}

function exigirSelecao(s) {
  if (s.confirmada) throw new Error('A resposta já foi confirmada.');
  if (s.selecionada === null) throw new Error('Nenhuma resposta foi selecionada.');
}

export function selecionar(s, letra) {
  const resposta = typeof letra === 'string' ? letra.trim().toUpperCase() : '';
  if (!letras.has(resposta)) throw new Error('Resposta deve ser A, B, C ou D.');
  perguntaAtiva(s);
  if (s.confirmada) throw new Error('A resposta desta pergunta já foi confirmada.');
  s.selecionada = resposta;
}

export function mudar(s) {
  perguntaAtiva(s);
  exigirSelecao(s);
  s.selecionada = null;
}

export function confirmar(s) {
  const pergunta = perguntaAtiva(s);
  exigirSelecao(s);
  if (!letras.has(pergunta.correta)) throw new Error('Gabarito inválido.');

  const acertou = s.selecionada === pergunta.correta;
  s.confirmada = true;
  if (acertou) s.acertos += 1;
  else s.erros += 1;
  return { acertou };
}

export function avancar(s) {
  perguntaAtiva(s);
  if (!s.confirmada) throw new Error('Confirme a resposta atual antes de avançar.');

  s.indice += 1;
  s.selecionada = null;
  s.confirmada = false;
  s.concluida = s.indice >= s.livro.perguntas.length;
  return !s.concluida;
}
