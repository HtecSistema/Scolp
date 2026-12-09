const URL = "https://script.google.com/macros/s/AKfycbzCJS3wEeaDALmBoWv-u29h0UKN_Ly5zJf_II82SxK6OwTfFryO6mz4hWjE9mXr_yFg0g/exec";
let dados = [];
let editIndex = -1;
let editLinha = -1;
let ultimoHash = '';
let timerFiltro;
const QUEUE_KEY = 'scolp_fila_offline';

function mostrarMsg(texto, tipo = 'sucesso') {
  const el = document.getElementById('msgSistema');
  el.textContent = texto;
  el.className = 'msg-sistema ' + tipo;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 4000);
}
function semAcento(txt) {
  return String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function maiusculo(txt) {
  return semAcento(txt).toUpperCase().trim();
}
function formatarCod(cod) {
  const n = String(cod || '').replace(/\D/g, '');
  if (!n) return '0000';
  return n.padStart(4, '0').slice(-4);
}
function formatarSetor(setor) {
  const n = String(setor || '').replace(/\D/g, '');
  if (!n) return '000';
  return n.padStart(3, '0').slice(-3);
}
function normalizar(txt) {
  return semAcento(txt).toLowerCase().trim();
}
function salvarLocal() {
  localStorage.setItem('cronograma_dados', JSON.stringify(dados));
}
function carregarLocal() {
  const salvo = localStorage.getItem('cronograma_dados');
  if (salvo) {
    dados = JSON.parse(salvo);
    renderizar();
  }
}
function getFila() {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; }
}
function salvarFila(f) { localStorage.setItem(QUEUE_KEY, JSON.stringify(f)); }
function atualizarAvisoPendente() {
  const el = document.getElementById('avisoPendente');
  if (!el) return;
  const f = getFila();
  if (f.length > 0) {
    el.textContent = f.length + ' item(ns) salvo(s) offline - Clique em ATUALIZAR para sincronizar';
    el.style.display = 'block';
  } else {
    el.style.display = 'none';
  }
}

function renderizar() {
  const qUnidade = normalizar(document.getElementById('pesqUnidade').value);
  const qData = normalizar(document.getElementById('pesqData').value);
  const qSetor = normalizar(document.getElementById('pesqSetor').value);
  const qConfirma = normalizar(document.getElementById('pesqConfirma').value);
  const qRetirado = normalizar(document.getElementById('pesqRetirado').value);
  const tbody = document.querySelector('#tab tbody');
  const marcados = JSON.parse(localStorage.getItem('marcados') || '[]');
  let html = '';

  for (let i = 0; i < dados.length; i++) {
    const d = dados[i];
    if (qUnidade && !normalizar(d.unidade).includes(qUnidade)) continue;
    if (qData && !normalizar(d.data.split('-').reverse().join('/')).includes(qData)) continue;
    if (qSetor && !normalizar(d.setor).includes(qSetor)) continue;
    if (qConfirma && !normalizar(d.ok).includes(qConfirma)) continue;
    if (qRetirado && !normalizar(d.retirado).includes(qRetirado)) continue;
    const dataBR = d.data ? d.data.split('-').reverse().join('/') : '';
    const cls = d.retirado === 'PENDENTE' ? 'pendente' : d.retirado === 'RETIRADO' ? 'retirado' : 'normal';
    const checked = marcados.includes(d.cod) ? 'checked' : '';
    const clsMarcado = marcados.includes(d.cod) ? 'marcado' : '';

    html += `<tr class="${cls} ${clsMarcado}" data-i="${i}"><td><input type="checkbox" ${checked} onchange="marcarFeito(this, '${d.cod}')"></td><td class="cod">${d.cod}</td><td>${d.unidade}</td><td>${d.responsavel}</td><td class="data">${dataBR}</td><td>${d.turno}</td><td>${d.ok}</td><td class="setor">${d.setor}</td><td>${d.retirado}</td></tr>`;
  }

  tbody.innerHTML = html;

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.onclick = (e) => {
      if (e.target.type === 'checkbox') return;
      document.querySelectorAll('#tab tbody tr').forEach(r => r.classList.remove('selecionado'));
      tr.classList.add('selecionado');
      const d = dados[+tr.dataset.i];
      document.getElementById('cod').value = d.cod;
      document.getElementById('unidade').value = d.unidade;
      document.getElementById('responsavel').value = d.responsavel;
      document.getElementById('data').value = d.data;
      document.getElementById('turno').value = d.turno;
      document.getElementById('ok').value = d.ok;
      document.getElementById('setor').value = d.setor;
      document.getElementById('retirado').value = d.retirado;
      editIndex = +tr.dataset.i;
      editLinha = editIndex + 2;
      if (document.getElementById('chkEditar').checked) {
        return;
      }
      if (d.ok === 'NTI') {
        mostrarMsg('NAO TEM INSERVIVEL PARA RETIRAR', 'erro');
        return;
      }
      irParaPatrimonio();
      buscarPorUnidadeSetor(d.unidade);
    };
  });
}

function marcarFeito(el, cod) {
  let marcados = JSON.parse(localStorage.getItem('marcados') || '[]');
  if (!marcados.includes(cod)) {
    marcados.push(cod);
    localStorage.setItem('marcados', JSON.stringify(marcados));
    el.closest('tr').classList.add('marcado');
    mostrarMsg('Marcado como feito: ' + cod, 'sucesso');
  } else {
    marcados = marcados.filter(c => c !== cod);
    localStorage.setItem('marcados', JSON.stringify(marcados));
    el.closest('tr').classList.remove('marcado');
    mostrarMsg('Desmarcado: ' + cod, 'aviso');
  }
}

function filtrar() {
  clearTimeout(timerFiltro);
  timerFiltro = setTimeout(renderizar, 150);
}
function limparLista() {
  dados = [];
  salvarLocal();
  renderizar();
  document.getElementById('pesqUnidade').value = '';
  document.getElementById('pesqData').value = '';
  document.getElementById('pesqSetor').value = '';
  document.getElementById('pesqConfirma').value = '';
  mostrarMsg('Lista limpa com sucesso!', 'aviso');
  document.getElementById('pesqRetirado').value = '';
}
async function sincronizarFila() {
  const fila = getFila();
  if (!fila.length) return true;
  mostrarMsg(`Sincronizando ${fila.length} item(ns) offline...`, 'aviso');
  for (const item of fila) {
    try {
      await fetch(URL + "?" + new URLSearchParams(item.params).toString());
    } catch(e) {
      mostrarMsg('Falha ao sincronizar. Tenta de novo.', 'erro');
      return false;
    }
  }
  salvarFila([]);
  atualizarAvisoPendente();
  mostrarMsg('Sincronizado! Todos os itens offline foram enviados.', 'sucesso');
  return true;
}
async function atualizar() {
  if (!navigator.onLine) {
    mostrarMsg('Você está offline! Mostrando dados salvos.', 'erro');
    carregarLocal();
    atualizarAvisoPendente();
    return;
  }
  if (getFila().length > 0) {
    const ok = await sincronizarFila();
    if (!ok) return;
  }
  mostrarMsg('Buscando dados...', 'aviso');
  const res = await fetch(URL, { cache: 'no-store' });
  const json = await res.json();
  const hash = json.length + '-' + (json[json.length-1]?.join('') || '');
  if (hash === ultimoHash) {
    mostrarMsg('Dados já estão atualizados!', 'sucesso');
    return;
  }
  ultimoHash = hash;
  dados = json.slice(1).map(r => {
    let data = r[3] || '';
    if (String(data).includes('T')) data = String(data).split('T')[0];
    if (String(data).includes('/')) {
      const p = String(data).split('/');
      data = `${p[2]}-${p[1]}-${p[0]}`;
    }
    return {
      cod: formatarCod(r[0] || ''),
      unidade: maiusculo(r[1] || ''),
      responsavel: maiusculo(r[2] || ''),
      data: data,
      turno: maiusculo(r[4] || ''),
      ok: maiusculo(r[5] || ''),
      setor: formatarSetor(r[6] || ''),
      retirado: maiusculo(r[7] || '')
    };
  });
  salvarLocal();
  requestAnimationFrame(() => renderizar());
  document.getElementById('avisoOffline').style.display = 'none';
  document.getElementById('avisoOnline').style.display = 'none';
  atualizarAvisoPendente();
  mostrarMsg('Dados atualizados! ' + dados.length + ' registros.', 'sucesso');
}

async function salvar() {
  const unidade = document.getElementById('unidade').value;
  if (!unidade) return mostrarMsg('Preencha a Unidade!', 'erro');
  if (editLinha === -1) gerarProximoCod();
  const novo = {
    cod: formatarCod(document.getElementById('cod').value),
    unidade: maiusculo(unidade),
    responsavel: maiusculo(document.getElementById('responsavel').value),
    data: document.getElementById('data').value,
    turno: maiusculo(document.getElementById('turno').value),
    ok: maiusculo(document.getElementById('ok').value),
    setor: formatarSetor(document.getElementById('setor').value),
    retirado: maiusculo(document.getElementById('retirado').value)
  };
  if (editLinha !== -1) {
    const params = { acao: "alterar", linha: editLinha, cod: novo.cod, unidade: novo.unidade, responsavel: novo.responsavel, data: novo.data, turno: novo.turno, ok: novo.ok, setor: novo.setor, retirado: novo.retirado };
    if (!navigator.onLine) {
      if (editIndex >= 0) dados[editIndex] = novo;
      salvarLocal();
      renderizar();
      const f = getFila(); f.push({ params }); salvarFila(f);
      atualizarAvisoPendente();
      editLinha = -1;
      limpar();
      mostrarMsg('Alterado offline no aparelho!', 'aviso');
      return;
    }
    await fetch(URL + "?" + new URLSearchParams(params).toString());
    editLinha = -1;
    limpar();
    mostrarMsg('Alterado com sucesso!', 'sucesso');
    atualizar();
    return;
  }
  const params = { acao: "salvar", cod: novo.cod, unidade: novo.unidade, responsavel: novo.responsavel, data: novo.data, turno: novo.turno, ok: novo.ok, setor: novo.setor, retirado: novo.retirado };
  if (!navigator.onLine) {
    dados.push(novo);
    salvarLocal();
    renderizar();
    const f = getFila(); f.push({ params }); salvarFila(f);
    atualizarAvisoPendente();
    limpar();
    mostrarMsg('Salvo offline no aparelho!', 'aviso');
    return;
  }
  await fetch(URL + "?" + new URLSearchParams(params).toString());
  limpar();
  mostrarMsg('Salvo com sucesso!', 'sucesso');
  atualizar();
}

function limpar() {
  document.getElementById('cod').value = '';
  document.getElementById('unidade').value = '';
  document.getElementById('responsavel').value = '';
  document.getElementById('data').value = '';
  document.getElementById('turno').value = '';
  document.getElementById('ok').value = '';
  document.getElementById('setor').value = '';
  document.getElementById('retirado').value = '';
  editIndex = -1;
  editLinha = -1;
  document.getElementById('unidade').disabled = true;
  document.getElementById('responsavel').disabled = true;
  document.getElementById('data').disabled = true;
  document.getElementById('turno').disabled = true;
  document.getElementById('ok').disabled = true;
  document.getElementById('setor').disabled = true;
  document.getElementById('retirado').disabled = true;
  document.getElementById('cod').disabled = true;
}

function marcarTodos(marcado) {
  document.querySelectorAll('#tab tbody input[type=checkbox]').forEach(c => {
    c.checked = marcado;
    c.closest('tr').classList.toggle('marcado', marcado);
  });
}
window.addEventListener('online', () => {
  document.getElementById('avisoOnline').style.display = 'block';
  document.getElementById('avisoOffline').style.display = 'none';
  atualizarAvisoPendente();
  if (getFila().length > 0) {
    mostrarMsg('Você voltou online! Clique em ATUALIZAR para sincronizar.', 'aviso');
  } else {
    mostrarMsg('Você voltou online! Clique em ATUALIZAR.', 'aviso');
  }
});
window.addEventListener('offline', () => {
  document.getElementById('avisoOffline').style.display = 'block';
  document.getElementById('avisoOnline').style.display = 'none';
  mostrarMsg('Você está offline! Mostrando dados salvos.', 'erro');
});
carregarLocal();
atualizarAvisoPendente();

function trocarAba(aba, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('ativo'));
  btn.classList.add('ativo');
  document.getElementById('abaUnidade').style.display = aba === 'unidade' ? 'block' : 'none';
  document.getElementById('abaPatrimonio').style.display = aba === 'patrimonio' ? 'block' : 'none';
  if (aba === 'patrimonio' && dadosRetirar.length === 0) atualizarRetirar();
}
function irParaPatrimonio() {
  trocarAba('patrimonio', document.querySelectorAll('.tab-btn')[1]);
}

let dadosRetirar = [];
let dadosProduto = [];
let retirarLinha = -1;
let timerFiltroPat;
let filtroUnidadeSetor = '';
let patNaoEncontrado = false;

function renderizarRetirar() {
  const tbody = document.querySelector('#tabRetirar tbody');
  let html = '';
  for (let i = 0; i < dadosRetirar.length; i++) {
    const d = dadosRetirar[i];
    if (filtroUnidadeSetor && !normalizar(d.unidadeSetor).includes(normalizar(filtroUnidadeSetor))) continue;
    const cls = d.status === 'RETIRADO' ? 'retirado' : '';
    const marcadosRetirar = JSON.parse(localStorage.getItem('marcadosRetirar') || '[]');
    const checked = marcadosRetirar.includes(d.pat) ? 'checked' : '';
    const clsMarcado = marcadosRetirar.includes(d.pat) ? 'marcado' : '';
    html += `<tr class="${cls} ${clsMarcado}" data-i="${i}"><td><input type="checkbox" ${checked} onchange="marcarFeitoRetirar(this, '${d.pat}')"></td><td>${d.cod}</td><td>${d.pat}</td><td>${d.descricao}</td><td>${d.local}</td><td>${d.unidadeSetor}</td><td>${d.status}</td><td>${d.insercao || ''}</td><td>${d.data || ''}</td></tr>`;
  }
  tbody.innerHTML = html;
  tbody.querySelectorAll('tr').forEach(tr => {
    tr.onclick = () => {
      document.querySelectorAll('#tabRetirar tbody tr').forEach(r => r.classList.remove('selecionado'));
      tr.classList.add('selecionado');
      const d = dadosRetirar[+tr.dataset.i];
      preencherRetirar(d);
      retirarLinha = +tr.dataset.i + 2;
      patNaoEncontrado = false;
      document.getElementById('rDescricao').disabled = true;
      window.scrollTo(0,0);
    };
  });
}

function filtrarPatrimonio() {
  clearTimeout(timerFiltroPat);
  timerFiltroPat = setTimeout(renderizarRetirar, 150);
}

function limparListaPatrimonio() {
  renderizarRetirar();
  mostrarMsg('Lista de Patrimônio limpa!', 'aviso');
}

function preencherRetirar(d) {
  document.getElementById('rCod').value = d.cod;
  document.getElementById('rDescricao').value = d.descricao;
  document.getElementById('rLocal').value = d.local;
  document.getElementById('rUnidadeSetor').value = d.unidadeSetor;
  document.getElementById('rStatus').value = d.status;
}

function limparRetirar() {
  const pb = document.getElementById('patBusca');
  if (pb) pb.value = '';
  document.getElementById('rCod').value = '';
  document.getElementById('rPat').value = '';
  document.getElementById('rDescricao').value = '';
  document.getElementById('rLocal').value = '';
  document.getElementById('rStatus').value = '';
  document.getElementById('rDescricao').disabled = true;
  retirarLinha = -1;
  patNaoEncontrado = false;
  document.querySelectorAll('#tabRetirar tbody tr').forEach(r => r.classList.remove('selecionado'));
  document.getElementById('rPat').focus();
  renderizarRetirar();
}

async function atualizarRetirar() {
  if (!navigator.onLine) {
    mostrarMsg('Você está offline! Mostrando dados salvos de Retirar.', 'erro');
    const salvo = localStorage.getItem('retirar_dados');
    if (salvo) {
      dadosRetirar = JSON.parse(salvo);
      renderizarRetirar();
    }
    return;
  }
  mostrarMsg('Buscando dados de Retirar...', 'aviso');
  try {
    const res = await fetch(URL + "?acao=listarRetirar", { cache: 'no-store' });
    const json = await res.json();
    dadosRetirar = json.slice(1).map(r => {
      let data = r[7] || '';
      if (String(data).includes('T')) {
        const d = new Date(data);
        data = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
      }
      return {
        cod: formatarCod(r[0] || ''),
        pat: formatarPat(r[1] || ''),
        descricao: maiusculo(r[2] || ''),
        local: maiusculo(r[3] || ''),
        unidadeSetor: maiusculo(r[4] || ''),
        status: maiusculo(r[5] || ''),
        insercao: maiusculo(r[6] || ''),
        data: data
      };
    });
    localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
    renderizarRetirar();
    mostrarMsg('Lista Retirar atualizada! ' + dadosRetirar.length + ' registros.', 'sucesso');
  } catch(e) {
    mostrarMsg('Erro ao buscar Retirar. Verifica a aba RETIRAR na planilha.', 'erro');
    const salvo = localStorage.getItem('retirar_dados');
    if (salvo) {
      dadosRetirar = JSON.parse(salvo);
      renderizarRetirar();
    }
  }
}

async function buscarPat() {
  const pat = document.getElementById('patBusca').value.trim();
  if (!pat) return mostrarMsg('Digite o PAT!', 'erro');
  if (dadosRetirar.length === 0) await atualizarRetirar();
  const enc = dadosRetirar.find(d => normalizar(d.pat) === normalizar(pat));
  if (!enc) {
    patNaoEncontrado = true;
    document.getElementById('rDescricao').disabled = false;
    document.getElementById('rDescricao').focus();
    return mostrarMsg('PAT não encontrado! Digite a DESCRIÇÃO clique em RETIRAR para lançar novo item.', 'erro');
  }
  const idx = dadosRetirar.indexOf(enc);
  preencherRetirar(enc);
  retirarLinha = idx + 2;
  patNaoEncontrado = false;
  document.getElementById('rDescricao').disabled = true;
  document.querySelectorAll('#tabRetirar tbody tr').forEach((tr, i) => {
    tr.classList.toggle('selecionado', i === idx);
  });
  mostrarMsg('Item encontrado: ' + enc.pat, 'sucesso');
}

async function buscarPorUnidadeSetor(us) {
  if (dadosRetirar.length === 0) await atualizarRetirar();
  filtroUnidadeSetor = us;
  renderizarRetirar();
  const encs = dadosRetirar.filter(d => normalizar(d.unidadeSetor).includes(normalizar(us)));
  if (encs.length === 0) {
    filtroUnidadeSetor = '';
    renderizarRetirar();
    return mostrarMsg('Nenhum patrimônio encontrado para esta Unidade! Mostrando tudo.', 'aviso');
  }
  document.getElementById('rUnidadeSetor').value = us;
  document.getElementById('rCod').value = '';
  document.getElementById('rDescricao').value = '';
  document.getElementById('rLocal').value = '';
  document.getElementById('rStatus').value = '';
  document.getElementById('rPat').value = '';
  document.getElementById('rDescricao').disabled = true;
  retirarLinha = -1;
  patNaoEncontrado = false;
  mostrarMsg(encs.length + ' patrimônio(s) encontrado(s) para ' + us + '!', 'sucesso');
}

async function retirarItem() {
  const patDigitado = document.getElementById('rPat').value.trim();
  const unidadeAtual = document.getElementById('rUnidadeSetor').value;
  const codAtual = document.getElementById('rCod').value;
  const descricaoAtual = document.getElementById('rDescricao').value;
  const localAtual = document.getElementById('rLocal').value;
  const statusAtual = document.getElementById('rStatus').value;
  const linhaAtual = retirarLinha;
  const eraNovo = patNaoEncontrado;
  const filtroAtual = filtroUnidadeSetor;
  const hoje = new Date();
  const dataHoje = String(hoje.getDate()).padStart(2, '0') + '/' + String(hoje.getMonth() + 1).padStart(2, '0') + '/' + hoje.getFullYear();
  document.getElementById('rCod').value = '';
  document.getElementById('rPat').value = '';
  document.getElementById('rDescricao').value = '';
  document.getElementById('rLocal').value = '';
  document.getElementById('rStatus').value = '';
  document.getElementById('rUnidadeSetor').value = unidadeAtual;
  document.getElementById('rDescricao').disabled = true;
  const pb = document.getElementById('patBusca');
  if (pb) pb.value = '';
  retirarLinha = -1;
  patNaoEncontrado = false;
  document.querySelectorAll('#tabRetirar tbody tr').forEach(r => r.classList.remove('selecionado'));
  document.getElementById('rPat').focus();
  if (eraNovo) {
    if (!descricaoAtual.trim()) return mostrarMsg('Digite a DESCRIÇÃO do bem!', 'erro');
    if (!patDigitado) return mostrarMsg('Digite o PAT!', 'erro');

let maiorCod = 0;
    dadosRetirar.forEach(d => {
      const n = parseInt(d.cod, 10);
      if (!isNaN(n) && n > maiorCod) maiorCod = n;
    });
    const proximoCod = String(maiorCod + 1).padStart(4, '0');

    const novo = {
      cod: proximoCod,

      pat: patDigitado,
      descricao: maiusculo(descricaoAtual),
      local: '',
      unidadeSetor: maiusculo(unidadeAtual),
      status: 'RETIRADO',
      insercao: 'INSERÇÃO NOVO',
      data: dataHoje
    };

    const params = { acao: "salvarRetirar", cod: novo.cod, pat: novo.pat, descricao: novo.descricao, local: novo.local, unidadeSetor: novo.unidadeSetor, status: novo.status, insercao: novo.insercao, data: novo.data, linhaAntiga: linhaAtual };
    if (!navigator.onLine) {
      dadosRetirar.push(novo);
      localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
      filtroUnidadeSetor = filtroAtual;
      renderizarRetirar();
      const f = getFila(); f.push({ params }); salvarFila(f);
      atualizarAvisoPendente();
      mostrarMsg('Novo item lançado offline como RETIRADO!', 'aviso');
      return;
    }

    await fetch(URL + "?" + new URLSearchParams(params).toString());
    if (linhaAtual !== -1 && linhaAtual > 1) {
      dadosRetirar.splice(linhaAtual - 2, 1);
      }
    dadosRetirar.push(novo);
    localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
    filtroUnidadeSetor = filtroAtual;
    renderizarRetirar();
    mostrarMsg('Novo item lançado como RETIRADO com sucesso!', 'sucesso');
    return;
      }
  if (linhaAtual === -1) return mostrarMsg('Selecione um item ou digite o PAT primeiro!', 'erro');
  if (statusAtual === 'RETIRADO') return mostrarMsg('Este item já está RETIRADO!', 'aviso');
  const idx = linhaAtual - 2;
  if (!navigator.onLine) {
    if (dadosRetirar[idx]) {
      dadosRetirar[idx].status = 'RETIRADO';
      dadosRetirar[idx].data = dataHoje;
      localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
      filtroUnidadeSetor = filtroAtual;
      renderizarRetirar();
    }
    const f = getFila();
    f.push({ params: { acao: "retirarMarcar", linha: linhaAtual } });
    salvarFila(f);
    atualizarAvisoPendente();
    mostrarMsg('Marcado como RETIRADO offline!', 'aviso');
    return;
  }
  await fetch(URL + "?" + new URLSearchParams({ acao: "retirarMarcar", linha: linhaAtual }).toString());
  if (dadosRetirar[idx]) {
    dadosRetirar[idx].status = 'RETIRADO';
    dadosRetirar[idx].data = dataHoje;
    localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
    filtroUnidadeSetor = filtroAtual;
    renderizarRetirar();
  }
  mostrarMsg('Item marcado como RETIRADO com sucesso!', 'sucesso');
}

atualizarRetirar();

function formatarPat(pat) {
  const n = String(pat || '').replace(/\D/g, '');
  if (!n) return '00000';
  return n.padStart(5, '0').slice(-5);
}

function confirmarSistema(texto, callback) {
  const modal = document.getElementById('modalConfirm');
  document.getElementById('modalTexto').innerHTML = texto.replace(/\n/g, '<br>');
  modal.style.display = 'flex';
  document.getElementById('modalSim').onclick = () => {
    modal.style.display = 'none';
    callback(true);
  };
  document.getElementById('modalNao').onclick = () => {
    modal.style.display = 'none';
    callback(false);
  };
}

async function buscarPatAutomatico() {
  let pat = document.getElementById('rPat').value.trim();
  if (pat.length < 4) return;
  pat = pat.padStart(5, '0');

  if (dadosRetirar.length === 0) {
    const salvo = localStorage.getItem('retirar_dados');
    if (salvo) { dadosRetirar = JSON.parse(salvo); renderizarRetirar(); }
    else await atualizarRetirar();
  }

  let enc = dadosRetirar.find(d => formatarPat(d.pat) === pat && normalizar(d.unidadeSetor) === normalizar(filtroUnidadeSetor));
  
  if (!enc) {
    const encGeral = dadosRetirar.find(d => formatarPat(d.pat) === pat);
    if (encGeral) {

      confirmarSistema(`O item não pertence a este setor!\n\nPatrimonio: <b style="color:red">${encGeral.pat}</b>\nDescrição: <b style="color:red">${encGeral.descricao}</b>\nSetor Atual: <b style="color:red">${encGeral.unidadeSetor}</b>\n\n<b>Queres localiza-lo para inserir no novo setor ${filtroUnidadeSetor} e retira-lo ?</b>`, async (quer) => {
     
        if (quer) {
          let produto = encGeral.descricao;
          const encProd = dadosProduto.find(p => formatarPat(p.pat) === pat);
          if (encProd) produto = encProd.descricao;
          else if (navigator.onLine) {
            try {
              const res = await fetch(URL + "?acao=buscarProduto&pat=" + encGeral.pat);
              const json = await res.json();
              if (json.produto) produto = json.produto;
            } catch(e) {}
          }
          preencherRetirar(encGeral);
          document.getElementById('rDescricao').value = maiusculo(produto);
          document.getElementById('rLocal').value = '';
          document.getElementById('rUnidadeSetor').value = filtroUnidadeSetor;
          const idxGeral = dadosRetirar.findIndex(d => formatarPat(d.pat) === formatarPat(encGeral.pat) && normalizar(d.unidadeSetor) === normalizar(encGeral.unidadeSetor));
          retirarLinha = idxGeral + 2;
          patNaoEncontrado = true;
          document.getElementById('rDescricao').disabled = false;
          document.getElementById('rDescricao').focus();
          mostrarMsg('Item localizado! Salvando automaticamente...', 'aviso');
          await retirarItem();
        } else {
          mostrarMsg('Item não pertence a este setor!', 'erro');
        }
      });

      return;
    }
    patNaoEncontrado = true;
    document.getElementById('rDescricao').disabled = false;
    document.getElementById('rDescricao').focus();
    mostrarMsg('PAT não encontrado! Digite a DESCRIÇÃO e clique em RETIRAR para lançar novo item.', 'erro');
    const encProd = dadosProduto.find(p => formatarPat(p.pat) === pat);
    if (encProd) {
      document.getElementById('rDescricao').value = encProd.descricao;
    } else if (navigator.onLine) {
      try {
        const res = await fetch(URL + "?acao=buscarProduto&pat=" + pat);
        const json = await res.json();
        if (json.produto) document.getElementById('rDescricao').value = maiusculo(json.produto);
      } catch(e) {}
    }
    return;
  }

  const idx = dadosRetirar.indexOf(enc);
  preencherRetirar(enc);
  retirarLinha = idx + 2;
  patNaoEncontrado = false;
  document.getElementById('rDescricao').disabled = true;
  document.querySelectorAll('#tabRetirar tbody tr').forEach((tr, i) => {
    tr.classList.toggle('selecionado', i === idx);
  });
  mostrarMsg('Item encontrado: ' + enc.pat + ' - Salvando automaticamente...', 'sucesso');
  await retirarItem();
}

document.getElementById('rPat').addEventListener('input', function() {
  this.value = this.value.replace(/\D/g, '').slice(0, 5);
  if (this.value.length === 5) buscarPatAutomatico();
});

function marcarFeitoRetirar(el, pat) {
  let marcados = JSON.parse(localStorage.getItem('marcadosRetirar') || '[]');
  if (!marcados.includes(pat)) {
    marcados.push(pat);
    localStorage.setItem('marcadosRetirar', JSON.stringify(marcados));
    el.closest('tr').classList.add('marcado');
    mostrarMsg('Marcado como feito: ' + pat, 'sucesso');
  } else {
    marcados = marcados.filter(p => p !== pat);
    localStorage.setItem('marcadosRetirar', JSON.stringify(marcados));
    el.closest('tr').classList.remove('marcado');
    mostrarMsg('Desmarcado: ' + pat, 'aviso');
  }
}

function marcarTodosRetirar(marcado) {
  document.querySelectorAll('#tabRetirar tbody input[type=checkbox]').forEach(c => {
    c.checked = marcado;
    c.closest('tr').classList.toggle('marcado', marcado);
  });
}

async function atualizarProduto() {
  if (!navigator.onLine) {
    mostrarMsg('Você está offline! Mostrando Produto salvo.', 'erro');
    const salvo = localStorage.getItem('produto_dados');
    if (salvo) {
      dadosProduto = JSON.parse(salvo);
    }
    return;
  }
  mostrarMsg('Buscando Produto...', 'aviso');
  try {
    const res = await fetch(URL + "?acao=listarProduto", { cache: 'no-store' });
    const json = await res.json();
    dadosProduto = json.slice(1).map(r => ({
      pat: formatarPat(r[1] || ''),
      descricao: maiusculo(r[2] || '')
    }));
    localStorage.setItem('produto_dados', JSON.stringify(dadosProduto));
    mostrarMsg('Produto atualizado! ' + dadosProduto.length + ' registros.', 'sucesso');
  } catch(e) {
    mostrarMsg('Erro ao buscar Produto.', 'erro');
    const salvo = localStorage.getItem('produto_dados');
    if (salvo) dadosProduto = JSON.parse(salvo);
  }
}

// Carrega do aparelho quando abre
const salvoProd = localStorage.getItem('produto_dados');
if (salvoProd) dadosProduto = JSON.parse(salvoProd);

function liberarCampos(liberar) {
  document.getElementById('unidade').disabled = !liberar;
  document.getElementById('responsavel').disabled = !liberar;
  document.getElementById('data').disabled = !liberar;
  document.getElementById('turno').disabled = !liberar;
  document.getElementById('ok').disabled = !liberar;
  document.getElementById('setor').disabled = !liberar;
  document.getElementById('retirado').disabled = !liberar;
  document.getElementById('cod').disabled = true;
  if (liberar) {
    document.getElementById('unidade').focus();
    gerarProximoCod();
  } else {
    document.getElementById('cod').value = '';
    document.getElementById('unidade').value = '';
    document.getElementById('responsavel').value = '';
    document.getElementById('data').value = '';
    document.getElementById('turno').value = '';
    document.getElementById('ok').value = '';
    document.getElementById('setor').value = '';
    document.getElementById('retirado').value = '';
    editIndex = -1;
    editLinha = -1;
  }
}

function gerarProximoCod() {
  if (editLinha !== -1) return;
  let maior = 0;
  dados.forEach(d => {
    const n = parseInt(d.cod, 10);
    if (!isNaN(n) && n > maior) maior = n;
  });
  const proximo = String(maior + 1).padStart(4, '0');
  document.getElementById('cod').value = proximo;
}

async function devolverItem() {
  if (retirarLinha === -1) return mostrarMsg('Selecione um item primeiro!', 'erro');
  const idx = retirarLinha - 2;
  if (!dadosRetirar[idx]) return mostrarMsg('Item não encontrado!', 'erro');
  if (dadosRetirar[idx].status !== 'RETIRADO') return mostrarMsg('Este item já está PENDENTE!', 'aviso');

  const item = dadosRetirar[idx];

  confirmarSistema(`Queres devolver o item?\n\nPatrimonio: <b style="color:red">${item.pat}</b>\nDescrição: <b style="color:red">${item.descricao}</b>\nSetor: <b style="color:red">${item.unidadeSetor}</b>`, async (quer) => {
    if (!quer) {
      mostrarMsg('Devolução cancelada!', 'aviso');
      return;
    }

    const hoje = new Date();
    const dataHoje = String(hoje.getDate()).padStart(2, '0') + '/' + String(hoje.getMonth() + 1).padStart(2, '0') + '/' + hoje.getFullYear();

    if (!navigator.onLine) {
      dadosRetirar[idx].status = 'PENDENTE';
      dadosRetirar[idx].data = dataHoje;
      localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
      renderizarRetirar();
      const f = getFila();
      f.push({ params: { acao: "devolverMarcar", linha: retirarLinha } });
      salvarFila(f);
      atualizarAvisoPendente();
      mostrarMsg('Devolvido offline!', 'aviso');
      limparRetirar();
      return;
    }

    await fetch(URL + "?" + new URLSearchParams({ acao: "devolverMarcar", linha: retirarLinha }).toString());
    dadosRetirar[idx].status = 'PENDENTE';
    dadosRetirar[idx].data = dataHoje;
    localStorage.setItem('retirar_dados', JSON.stringify(dadosRetirar));
    renderizarRetirar();
    mostrarMsg('Item devolvido com sucesso!', 'sucesso');
    limparRetirar();
  });
}
