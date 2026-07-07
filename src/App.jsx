import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Login from './pages/Login.jsx'
import Agenda from './pages/Agenda.jsx'
import Pacientes from './pages/Pacientes.jsx'
import Layout from './components/Layout.jsx'

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = carregando
  const [perfil, setPerfil] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setPerfil(null); return }
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data }) => setPerfil(data))
  }, [session])

  if (session === undefined) return <div className="tela-cheia">Carregando…</div>
  if (!session) return <Login />

  return (
    <Layout perfil={perfil}>
      <Routes>
        <Route path="/" element={<Navigate to="/agenda" replace />} />
        <Route path="/agenda" element={<Agenda perfil={perfil} />} />
        <Route path="/pacientes" element={<Pacientes perfil={perfil} />} />
        <Route path="*" element={<Navigate to="/agenda" replace />} />
      </Routes>
    </Layout>
  )
}
