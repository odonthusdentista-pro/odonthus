import { NavLink } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function Layout({ perfil, children }) {
  return (
    <div className="app">
      <header className="topo">
        <div className="marca">
          <img src="/icons/icon-192.png" alt="" />
          <div>
            <strong>Clínica Odonthus</strong>
            <span>Excelência em Odontologia</span>
          </div>
        </div>
        <nav>
          <NavLink to="/agenda">Agenda</NavLink>
          <NavLink to="/pacientes">Pacientes</NavLink>
        </nav>
        <div className="usuario">
          <span>{perfil?.nome || '…'}</span>
          <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </header>
      <main>{children}</main>
    </div>
  )
}
