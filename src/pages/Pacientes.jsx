import { useEffect, useState, useCallback } from 'react'
import { supabase, fmtData } from '../lib/supabase'

const VAZIO = {
  nome: '', whatsapp: '', telefone: '', email: '',
  data_nascimento: '', cpf: '', endereco: '', como_conheceu: '', observacoes: ''
}

export default function Pacientes({ perfil }) {
  const [lista, setLista] = useState([])
  const [busca, setBusca] = useState('')
  const [form, setForm] = useState(null) // null | objeto (novo ou edição)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    let q = supabase.from('pacientes').select('*').eq('ativo', true).order('nome')
    if (busca.trim()) q = q.ilike('nome', `%${busca.trim()}%`)
    const { data } = await q.limit(100)
    setLista(data || [])
  }, [busca])

  useEffect(() => { carregar() }, [carregar])

  function campo(k, v) { setForm((f) => ({ ...f, [k]: v })) }

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    const dados = { ...form }
    if (dados.whatsapp) dados.whatsapp = dados.whatsapp.replace(/\D/g, '')
    if (!dados.data_nascimento) dados.data_nascimento = null
    if (!dados.cpf) dados.cpf = null

    const { error } = dados.id
      ? await supabase.from('pacientes').update(dados).eq('id', dados.id)
      : await supabase.from('pacientes').insert(dados)

    if (error) {
      setErro(error.code === '23505' ? 'Já existe paciente com esse CPF.' : error.message)
      return
    }
    setForm(null)
    carregar()
  }

  async function arquivar(p) {
    if (!confirm(`Arquivar ${p.nome}? O histórico é mantido.`)) return
    await supabase.from('pacientes').update({ ativo: false }).eq('id', p.id)
    carregar()
  }

  return (
    <div className="pagina">
      <div className="barra-agenda">
        <input className="busca" placeholder="Buscar paciente…" value={busca}
          onChange={(e) => setBusca(e.target.value)} />
        <button onClick={() => setForm({ ...VAZIO })}>+ Novo paciente</button>
      </div>

      <div className="tabela">
        {lista.map((p) => (
          <div key={p.id} className="linha" onClick={() => setForm(p)}>
            <div>
              <strong>{p.nome}</strong>
              <span>{p.whatsapp ? `📱 ${p.whatsapp}` : 'sem WhatsApp'}
                {p.data_nascimento ? ` · nasc. ${fmtData(p.data_nascimento + 'T12:00:00')}` : ''}</span>
            </div>
            {p.whatsapp && (
              <a className="whats-mini" href={`https://wa.me/${p.whatsapp}`} target="_blank"
                rel="noreferrer" onClick={(e) => e.stopPropagation()}>WhatsApp</a>
            )}
          </div>
        ))}
        {lista.length === 0 && <p className="vazio">Nenhum paciente encontrado.</p>}
      </div>

      {form && (
        <div className="fundo-modal" onClick={() => setForm(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{form.id ? 'Editar paciente' : 'Novo paciente'}</h3>
            <form onSubmit={salvar}>
              <input placeholder="Nome completo *" value={form.nome} required
                onChange={(e) => campo('nome', e.target.value)} />
              <input placeholder="WhatsApp com DDI (ex.: 5521999999999)" value={form.whatsapp || ''}
                onChange={(e) => campo('whatsapp', e.target.value)} />
              <input placeholder="Telefone alternativo" value={form.telefone || ''}
                onChange={(e) => campo('telefone', e.target.value)} />
              <input type="email" placeholder="E-mail" value={form.email || ''}
                onChange={(e) => campo('email', e.target.value)} />
              <label className="rotulo">Data de nascimento
                <input type="date" value={form.data_nascimento || ''}
                  onChange={(e) => campo('data_nascimento', e.target.value)} />
              </label>
              <input placeholder="CPF" value={form.cpf || ''}
                onChange={(e) => campo('cpf', e.target.value)} />
              <input placeholder="Endereço" value={form.endereco || ''}
                onChange={(e) => campo('endereco', e.target.value)} />
              <input placeholder="Como conheceu a clínica?" value={form.como_conheceu || ''}
                onChange={(e) => campo('como_conheceu', e.target.value)} />
              <textarea placeholder="Observações" rows={2} value={form.observacoes || ''}
                onChange={(e) => campo('observacoes', e.target.value)} />
              {erro && <p className="erro">{erro}</p>}
              <button type="submit">{form.id ? 'Salvar alterações' : 'Cadastrar'}</button>
              {form.id && perfil?.role === 'admin' && (
                <button type="button" className="perigo" onClick={() => arquivar(form)}>Arquivar paciente</button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
