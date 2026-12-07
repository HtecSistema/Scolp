const URL = "https://script.google.com/macros/s/AKfycbzCJS3wEeaDALmBoWv-u29h0UKN_Ly5zJf_II82SxK6OwTfFryO6mz4hWjE9mXr_yFg0g/exec";
let dados = [];
let editIndex = -1;
let editLinha = -1;

function mostrarMsg(texto, tipo = 'sucesso') {
  const el = document.getElementById('msgSistema');
  el.textContent = texto;
  el.className = 'msg-sistema ' + tipo;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 3000);
}

function normalizar(txt) {
  return String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function salvarLocal() {
  localStorage.setItem('cronograma_dados', JSON.stringify(dados));
  localStorage.setItem('cronograma_data', new Date().toLocaleString('pt-BR'));
}

function carregarLocal() {
  const salvo = localStorage.getItem('cronograma_dados');
  if (salvo) {
    dados = JSON.parse(salvo);
    renderizar();
    document.getElementById('avisoOffline').style.display = 'block';
  }
}

function renderizar() {
  const qUnidade = normalizar(document.getElementById('pesqUnidade').value);
  const qTurno = normalizar(document.getElementById('pesqTurno').value);
  const qSetor = normalizar(document.getElementById('pesqSetor').value);
  const tbody = document.querySelector('#tab tbody');
  tbody.innerHTML = '';
  dados.forEach((d, i) => {
    if (qUnidade && !normalizar(d.unidade).includes(qUnidade)) return;
    if (qTurno && !normalizar(d.turno).includes(qTurno)) return;
    if (qSetor && !normalizar(d.setor).includes(qSetor)) return;
    const tr = document.createElement('tr');
    const dataBR = d.data ? d.data.split('-').reverse().join('/') : '';
    tr.innerHTML = `<td><input type="checkbox" onchange="this.closest('tr').classList.toggle('marcado', this.checked)"></td><td>${d.cod}</td><td>${d.unidade}</td><td>${d.responsavel}</td><td>${dataBR}</td><td>${d.turno}</td><td>${d.ok}</td><td>${d.setor}</td>`;
    tr.onclick = (e) => {
      if (e.target.type === 'checkbox') return;
      document.querySelectorAll('#tab tbody tr').forEach(r => r.classList.remove('selecionado'));
      tr.classList.add('selecionado');
      document.getElementById('cod').value = d.cod;
      document.getElementById('unidade').value = d.unidade;
      document.getElementById('responsavel').value = d.responsavel;
      document.getElementById('data').value = d.data;
      document.getElementById('turno').value = d.turno;
      document.getElementById('ok').value = d.ok;
      document.getElementById('setor').value = d.setor;
      editIndex = i;
      editLinha = i + 2;
      window.scrollTo(0,0);
    };
    tbody.appendChild(tr);
  });
}

function filtrar() {
  renderizar();
}

function limparLista() {
  dados = [];
  document.querySelector('#tab tbody').innerHTML = '';
  document.getElementById('pesqUnidade').value = '';
  document.getElementById('pesqTurno').value = '';
  document.getElementById('pesqSetor').value = '';
  mostrarMsg('Lista limpa com sucesso!', 'aviso');
}

async function atualizar() {
  if (!navigator.onLine) {
    mostrarMsg('Você está offline! Mostrando dados salvos.', 'erro');
    carregarLocal();
    return;
  }
  mostrarMsg('Buscando dados...', 'aviso');
  const res = await fetch(URL);
  const json = await res.json();
  dados = json.slice(1).map(r => {
    let data = r[3] || '';
    if (String(data).includes('T')) data = String(data).split('T')[0];
    if (String(data).includes('/')) {
      const p = String(data).split('/');
      data = `${p[2]}-${p[1]}-${p[0]}`;
    }
    let turno = String(r[4] || '').trim().toUpperCase();
    if (turno === 'MANHA' || turno === 'MANHÃ') turno = 'Manhã';
    if (turno === 'TARDE') turno = 'Tarde';
    if (turno === 'NOITE') turno = 'Noite';
    let ok = String(r[5] || '').trim().toUpperCase();
    if (ok === 'OK' || ok === 'SIM') ok = 'Sim';
    if (ok === 'NAO' || ok === 'NÃO') ok = 'Não';
    if (ok === 'PENDENTE') ok = 'Pendente';
    return {
      cod: r[0] || '',
      unidade: r[1] || '',
      responsavel: r[2] || '',
      data: data,
      turno: turno,
      ok: ok,
      setor: String(r[6] || '').trim()
    };
  });
  salvarLocal();
  renderizar();
  document.getElementById('avisoOffline').style.display = 'none';
  document.getElementById('avisoOnline').style.display = 'none';
  mostrarMsg('Dados atualizados com sucesso! ' + dados.length + ' registros.', 'sucesso');
}

async function salvar() {
  const unidade = document.getElementById('unidade').value;
  if (!unidade) return mostrarMsg('Preencha a Unidade!', 'erro');
  if (!navigator.onLine) return mostrarMsg('Offline! Não dá pra salvar agora.', 'erro');
  const params = new URLSearchParams({
    acao: "salvar",
    cod: document.getElementById('cod').value,
    unidade: unidade,
    responsavel: document.getElementById('responsavel').value,
    data: document.getElementById('data').value,
    turno: document.getElementById('turno').value,
    ok: document.getElementById('ok').value,
    setor: document.getElementById('setor').value
  });
  await fetch(URL + "?" + params.toString());
  limpar();
  mostrarMsg('Salvo com sucesso!', 'sucesso');
  atualizar();
}

async function alterar() {
  if (editLinha === -1) return mostrarMsg('Selecione um item da lista!', 'erro');
  if (!navigator.onLine) return mostrarMsg('Offline! Não dá pra alterar agora.', 'erro');
  const params = new URLSearchParams({
    acao: "alterar",
    linha: editLinha,
    cod: document.getElementById('cod').value,
    unidade: document.getElementById('unidade').value,
    responsavel: document.getElementById('responsavel').value,
    data: document.getElementById('data').value,
    turno: document.getElementById('turno').value,
    ok: document.getElementById('ok').value,
    setor: document.getElementById('setor').value
  });
  await fetch(URL + "?" + params.toString());
  editLinha = -1;
  limpar();
  mostrarMsg('Alterado com sucesso!', 'sucesso');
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
  mostrarMsg('Você voltou online! Clique em ATUALIZAR.', 'aviso');
});
window.addEventListener('offline', () => {
  document.getElementById('avisoOffline').style.display = 'block';
  document.getElementById('avisoOnline').style.display = 'none';
  mostrarMsg('Você está offline! Mostrando dados salvos.', 'erro');
});

carregarLocal();