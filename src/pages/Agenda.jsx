import { useEffect, useMemo, useState, useCallback } from 'react'
import { supabase, fmtHora, fmtData, STATUS_LABEL, STATUS_COR } from '../lib/supabase'

const NUM_CADEIRAS = 2
const HORA_INICIO = 8
const HORA_FIM = 19
const SLOT_MIN = 30

function slotsDoDia() {
  const slots = []
  for (let h = HORA_INICIO; h < HORA_FIM; h++)
    for (let m = 0; m < 60; m += SLOT_MIN)
      slots.push({ h, m })
  return slots
}

export default function Agenda({ perfil }) {
  const hoje = new Date().toISOString().slice(0, 10)
  const [data, setData] = useState(hoje)
  const [agendamentos, setAgendamentos] = useState([])
  const [dentistas, setDentistas] = useState([])
  const [pacientes, setPacientes] = useState([])
  const [msgTemplate, setMsgTemplate] = useState('')
  const [modal, setModal] = useState(null) // {tipo:'novo', cadeira, h, m} | {tipo:'detalhe', ag}
  const [filtroDentista, setFiltroDentista] = useState('todos')
  const slots = useMemo(slotsDoDia, [])

  const carregar = useCallback(async () => {
    const ini = new Date(`${data}T00:00:00`)
    const fim = new Date(`${data}T23:59:59`)
    const { data: ags } = await supabase
      .from('agendamentos')
      .select('*, paciente:pacientes(id, nome, whatsapp), dentista:profiles!agendamentos_dentista_id_fkey(id, nome, cor_agenda)')
      .gte('inicio', ini.toISOString())
      .lte('inicio', fim.toISOString())
      .order('inicio')
    setAgendamentos(ags || [])
  }, [data])

  useEffect(() => { carregar() }, [carregar])

  useEffect(() => {
    supabase.from('profiles').select('id, nome, cor_agenda').eq('role', 'dentista').eq('ativo', true)
      .then(({ data }) => setDentistas(data || []))
    supabase.from('pacientes').select('id, nome, whatsapp').eq('ativo', true).order('nome')
      .then(({ data }) => setPacientes(data || []))
    supabase.from('configuracoes').select('valor').eq('chave', 'msg_confirmacao').single()
      .then(({ data }) => setMsgTemplate(data?.valor || ''))
  }, [])

  const visiveis = filtroDentista === 'todos'
    ? agendamentos
    : agendamentos.filter((a) => a.dentista_id === filtroDentista)

  function agDoSlot(cadeira, h, m) {
    const t = new Date(`${data}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`)
    return visiveis.find((a) => {
      if (a.cadeira !== cadeira) return false
      if (['cancelado'].includes(a.status)) return false
      const ini = new Date(a.inicio), fim = new Date(a.fim)
      return t >= ini && t < fim
    })
  }

  function mudarDia(delta) {
    const d = new Date(`${data}T12:00:00`)
    d.setDate(d.getDate() + delta)
    setData(d.toISOString().slice(0, 10))
  }

  async function mudarStatus(ag, status) {
    await supabase.from('agendamentos').update({ status }).eq('id', ag.id)
    setModal(null)
    carregar()
  }

  async function confirmarWhatsApp(ag) {
    const numero = (ag.paciente?.whatsapp || '').replace(/\D/g, '')
    if (!numero) { alert('Paciente sem WhatsApp cadastrado.'); return }
    const msg = String(msgTemplate)
      .replaceAll('{nome}', ag.paciente?.nome?.split(' ')[0] || '')
      .replaceAll('{data}', fmtData(ag.inicio))
      .replaceAll('{hora}', fmtHora(ag.inicio))
      .replaceAll('{dentista}', ag.dentista?.nome || '')
    await supabase.from('confirmacoes_whatsapp').insert({
      agendamento_id: ag.id, enviado_por: perfil?.id
    })
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  return (
    <div className="pagina">
      <div className="barra-agenda">
        <div className="nav-data">
          <button onClick={() => mudarDia(-1)}>‹</button>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          <button onClick={() => mudarDia(1)}>›</button>
          {data !== hoje && <button className="link" onClick={() => setData(hoje)}>Hoje</button>}
        </div>
        <div className="chips">
          <button className={filtroDentista === 'todos' ? 'chip ativo' : 'chip'}
            onClick={() => setFiltroDentista('todos')}>Todos</button>
          {dentistas.map((d) => (
            <button key={d.id}
              className={filtroDentista === d.id ? 'chip ativo' : 'chip'}
              style={{ '--cor': d.cor_agenda }}
              onClick={() => setFiltroDentista(filtroDentista === d.id ? 'todos' : d.id)}>
              <i /> {d.nome.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grade" style={{ '--cadeiras': NUM_CADEIRAS }}>
        <div className="col-horas">
          <div className="cabecalho-col" />
          {slots.map(({ h, m }) => (
            <div key={`${h}${m}`} className="slot-hora">
              {m === 0 ? `${String(h).padStart(2, '0')}:00` : ''}
            </div>
          ))}
        </div>
        {Array.from({ length: NUM_CADEIRAS }, (_, i) => i + 1).map((cadeira) => (
          <div key={cadeira} className="col-cadeira">
            <div className="cabecalho-col">Cadeira {cadeira}</div>
            {slots.map(({ h, m }) => {
              const ag = agDoSlot(cadeira, h, m)
              const inicioDoAg = ag && fmtHora(ag.inicio) === `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
              if (ag && !inicioDoAg) return <div key={`${h}${m}`} className="slot ocupado-cont" style={{ '--cor': ag.dentista?.cor_agenda }} />
              if (ag) return (
                <div key={`${h}${m}`} className="slot ocupado" style={{ '--cor': ag.dentista?.cor_agenda }}
                  onClick={() => setModal({ tipo: 'detalhe', ag })}>
                  <strong>{ag.paciente?.nome}</strong>
                  <span>{ag.procedimento || '—'} · {ag.dentista?.nome?.split(' ')[0]}</span>
                  <em style={{ background: STATUS_COR[ag.status] }}>{STATUS_LABEL[ag.status]}</em>
                </div>
              )
              return (
                <div key={`${h}${m}`} className="slot livre"
                  onClick={() => setModal({ tipo: 'novo', cadeira, h, m })}>+</div>
              )
            })}
          </div>
        ))}
      </div>

      {modal?.tipo === 'novo' && (
        <ModalNovo modal={modal} data={data} dentistas={dentistas} pacientes={pacientes}
          perfil={perfil} fechar={() => setModal(null)} salvo={() => { setModal(null); carregar() }} />
      )}
      {modal?.tipo === 'detalhe' && (
        <div className="fundo-modal" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{modal.ag.paciente?.nome}</h3>
            <p className="sub">
              {fmtData(modal.ag.inicio)} · {fmtHora(modal.ag.inicio)}–{fmtHora(modal.ag.fim)} ·
              Cadeira {modal.ag.cadeira} · {modal.ag.dentista?.nome}
            </p>
            {modal.ag.procedimento && <p>{modal.ag.procedimento}</p>}
            {modal.ag.observacoes && <p className="obs">{modal.ag.observacoes}</p>}
            <button className="whatsapp" onClick={() => confirmarWhatsApp(modal.ag)}>
              Confirmar via WhatsApp
            </button>
            <div className="acoes-status">
              {Object.keys(STATUS_LABEL).map((s) => (
                <button key={s} disabled={s === modal.ag.status}
                  style={{ '--cor': STATUS_COR[s] }}
                  onClick={() => mudarStatus(modal.ag, s)}>{STATUS_LABEL[s]}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ModalNovo({ modal, data, dentistas, pacientes, perfil, fechar, salvo }) {
  const [pacienteId, setPacienteId] = useState('')
  const [dentistaId, setDentistaId] = useState(dentistas[0]?.id || '')
  const [duracao, setDuracao] = useState(30)
  const [procedimento, setProcedimento] = useState('')
  const [obs, setObs] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')

  const filtrados = pacientes.filter((p) =>
    p.nome.toLowerCase().includes(busca.toLowerCase())).slice(0, 8)

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    if (!pacienteId) { setErro('Selecione o paciente.'); return }
    const inicio = new Date(`${data}T${String(modal.h).padStart(2, '0')}:${String(modal.m).padStart(2, '0')}:00`)
    const fim = new Date(inicio.getTime() + duracao * 60000)
    const { error } = await supabase.from('agendamentos').insert({
      paciente_id: pacienteId,
      dentista_id: dentistaId,
      cadeira: modal.cadeira,
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
      procedimento, observacoes: obs,
      criado_por: perfil?.id
    })
    if (error) {
      setErro(error.message.includes('conflito') || error.code === '23P01'
        ? 'Conflito de horário: cadeira ou dentista já ocupados nesse intervalo.'
        : 'Erro ao salvar: ' + error.message)
      return
    }
    salvo()
  }

  return (
    <div className="fundo-modal" onClick={fechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Novo agendamento</h3>
        <p className="sub">Cadeira {modal.cadeira} · {String(modal.h).padStart(2, '0')}:{String(modal.m).padStart(2, '0')}</p>
        <form onSubmit={salvar}>
          <input placeholder="Buscar paciente…" value={busca} onChange={(e) => { setBusca(e.target.value); setPacienteId('') }} />
          {busca && !pacienteId && (
            <div className="lista-busca">
              {filtrados.map((p) => (
                <div key={p.id} onClick={() => { setPacienteId(p.id); setBusca(p.nome) }}>{p.nome}</div>
              ))}
              {filtrados.length === 0 && <div className="vazio">Nenhum paciente — cadastre na aba Pacientes</div>}
            </div>
          )}
          <select value={dentistaId} onChange={(e) => setDentistaId(e.target.value)} required>
            {dentistas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
          <select value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
            {[30, 60, 90, 120].map((d) => <option key={d} value={d}>{d} min</option>)}
          </select>
          <input placeholder="Procedimento (ex.: Avaliação, Limpeza)" value={procedimento}
            onChange={(e) => setProcedimento(e.target.value)} />
          <textarea placeholder="Observações" value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
          {erro && <p className="erro">{erro}</p>}
          <button type="submit">Agendar</button>
        </form>
      </div>
    </div>
  )
}
