import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/contexts/AuthContext'
import { AlcadasProvider } from '@/contexts/AlcadasContext'
import { RotaProtegida } from '@/components/RotaProtegida'

// Telas do Sistema Planner Engenharia
import Login from '@/pages/Login'
import Mapa from '@/pages/Mapa'
import Painel from '@/pages/Painel'
import Obras from '@/pages/Obras'
import Engenheiros from '@/pages/Engenheiros'
import Auditoria from '@/pages/Auditoria'
import Equipamentos from '@/pages/Equipamentos'
import Qualidade from '@/pages/Qualidade'
import Almoxarifado from '@/pages/Almoxarifado'
import Seguranca from '@/pages/Seguranca'
import Medicao from '@/pages/Medicao'
import Terceirizados from '@/pages/Terceirizados'
import Usuarios from '@/pages/Usuarios'
import NotFound from '@/pages/NotFound'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <AlcadasProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Routes>
            {/* Rota pública de login */}
            <Route path="/login" element={<Login />} />

            {/* Redirecionamento da raiz para o Mapa */}
            <Route
              path="/"
              element={
                <RotaProtegida>
                  <Navigate to="/mapa" replace />
                </RotaProtegida>
              }
            />

            {/* Telas protegidas do sistema */}
            <Route
              path="/mapa"
              element={
                <RotaProtegida>
                  <Mapa />
                </RotaProtegida>
              }
            />
            <Route
              path="/painel"
              element={
                <RotaProtegida>
                  <Painel />
                </RotaProtegida>
              }
            />
            <Route
              path="/obras"
              element={
                <RotaProtegida>
                  <Obras />
                </RotaProtegida>
              }
            />
            <Route
              path="/engenheiros"
              element={
                <RotaProtegida>
                  <Engenheiros />
                </RotaProtegida>
              }
            />
            <Route
              path="/qualidade"
              element={
                <RotaProtegida>
                  <Qualidade />
                </RotaProtegida>
              }
            />
            <Route
              path="/auditoria"
              element={
                <RotaProtegida>
                  <Auditoria />
                </RotaProtegida>
              }
            />
            <Route
              path="/medicao"
              element={
                <RotaProtegida>
                  <Medicao />
                </RotaProtegida>
              }
            />
            <Route
              path="/equipamentos"
              element={
                <RotaProtegida>
                  <Equipamentos />
                </RotaProtegida>
              }
            />
            <Route
              path="/almoxarifado"
              element={
                <RotaProtegida>
                  <Almoxarifado />
                </RotaProtegida>
              }
            />
            <Route
              path="/seguranca"
              element={
                <RotaProtegida>
                  <Seguranca />
                </RotaProtegida>
              }
            />
            <Route
              path="/terceirizados"
              element={
                <RotaProtegida>
                  <Terceirizados />
                </RotaProtegida>
              }
            />
            <Route
              path="/usuarios"
              element={
                <RotaProtegida>
                  <Usuarios />
                </RotaProtegida>
              }
            />
            {/* Rota 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </AlcadasProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
