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
  const qTurno = normalizar(document.getElementById('pesqTurno').value);
  const qSetor = normalizar(document.getElementById('pesqSetor').value);
  const tbody = document.querySelector('#tab tbody');
  let html = '';
  for (let i = 0; i < dados.length; i++) {
    const d = dados[i];
    if (qUnidade && !normalizar(d.unidade).includes(qUnidade)) continue;
    if (qTurno && !normalizar(d.turno).includes(qTurno)) continue;
    if (qSetor && !normalizar(d.setor).includes(qSetor)) continue;
    const dataBR = d.data ? d.data.split('-').reverse().join('/') : '';
    const cls = d.retirado === 'PENDENTE' ? 'pendente' : d.retirado === 'RETIRADO' ? 'retirado' : 'normal';
    html += `<tr class="${cls}" data-i="${i}"><td><input type="checkbox" onchange="this.closest('tr').classList.toggle('marcado', this.checked)"></td><td class="cod">${d.cod}</td><td>${d.unidade}</td><td>${d.responsavel}</td><td class="data">${dataBR}</td><td>${d.turno}</td><td>${d.ok}</td><td class="setor">${d.setor}</td><td>${d.retirado}</td></tr>`;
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
      window.scrollTo(0,0);
    };
  });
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
  document.getElementById('pesqTurno').value = '';
  document.getElementById('pesqSetor').value = '';
  mostrarMsg('Lista limpa com sucesso!', 'aviso');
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
