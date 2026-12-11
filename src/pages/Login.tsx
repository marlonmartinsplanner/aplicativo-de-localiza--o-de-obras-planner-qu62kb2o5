import { useState, type FormEvent } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { ClientResponseError } from 'pocketbase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Lock, Mail, ArrowRight, ShieldCheck, HardHat, AlertCircle } from 'lucide-react'
import { isEmailCorporativo, MSG_EMAIL_CORPORATIVO, DOMINIO_CORPORATIVO } from '@/utils/auth'
import { useToast } from '@/hooks/use-toast'
import logoPlanner from '@/assets/construtora-planner-engenharia-60ea4.png'
// Nova arte institucional Planner: versão clara no painel lateral e versão escura atrás do formulário
import arteClaraPlanner from '@/assets/imagemgerada1796348556913-d3dc6.png'
import arteEscuraPlanner from '@/assets/fundodiagramadaplanner-7e103.png'

export default function Login() {
  const { login, criarConta, recuperarSenha, estaAutenticado, carregando } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [email, setEmail] = useState('marlon_martins@construtoraplanner.com.br')
  const [senha, setSenha] = useState('Skip@Pass')
  const [submetendo, setSubmetendo] = useState(false)
  const [erroLogin, setErroLogin] = useState<string | null>(null)

  // Cadastro (primeiro acesso) — apenas e-mail do domínio corporativo
  const [modoCadastro, setModoCadastro] = useState(false)
  const [nomeCadastro, setNomeCadastro] = useState('')
  const [confirmaSenha, setConfirmaSenha] = useState('')
  const [erroCadastro, setErroCadastro] = useState<string | null>(null)

  // Modal de Recuperação de Senha
  const [modalRecuperarAberto, setModalRecuperarAberto] = useState(false)
  const [emailRecuperacao, setEmailRecuperacao] = useState('')
  const [enviandoRecuperacao, setEnviandoRecuperacao] = useState(false)

  if (carregando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <HardHat className="w-10 h-10 text-planner-blue animate-bounce" />
          <p className="text-sm text-muted-foreground font-medium">Carregando sistema Planner...</p>
        </div>
      </div>
    )
  }

  if (estaAutenticado) {
    return <Navigate to="/mapa" replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErroLogin(null)
    setSubmetendo(true)

    try {
      await login(email.trim(), senha)
      toast({
        title: 'Bem-vindo à Planner Engenharia',
        description: 'Autenticação realizada com sucesso.',
      })
      navigate('/mapa')
    } catch (err: unknown) {
      console.error('Falha de login:', err)
      const ehCredenciaisInvalidas =
        err instanceof ClientResponseError && (err.status === 400 || err.status === 401)
      const mensagem = ehCredenciaisInvalidas
        ? 'E-mail ou senha incorretos. Verifique suas credenciais.'
        : err instanceof Error
          ? err.message
          : 'E-mail ou senha incorretos. Verifique suas credenciais.'
      setErroLogin(mensagem)
      toast({
        variant: 'destructive',
        title: 'Falha no login',
        description: 'Não foi possível autenticar. Verifique o e-mail e a senha.',
      })
    } finally {
      setSubmetendo(false)
    }
  }

  const handleCadastro = async (e: FormEvent) => {
    e.preventDefault()
    setErroCadastro(null)
    const emailLimpo = email.trim()

    // Validação de domínio: mensura e barra ANTES de enviar qualquer request.
    if (!isEmailCorporativo(emailLimpo)) {
      setErroCadastro(
        `Cadastro permitido apenas com e-mail do domínio ${DOMINIO_CORPORATIVO} — use sua conta corporativa da Planner Engenharia.`,
      )
      return
    }
    if (!nomeCadastro.trim()) {
      setErroCadastro('Informe o seu nome completo.')
      return
    }
    if (senha.length < 8) {
      setErroCadastro('A senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (senha !== confirmaSenha) {
      setErroCadastro('As senhas não conferem.')
      return
    }

    setSubmetendo(true)
    try {
      await criarConta(emailLimpo, nomeCadastro.trim(), senha)
      toast({
        title: 'Conta criada',
        description: 'Cadastro realizado com sucesso. Faça login para continuar.',
      })
      // Volta para o login já com o e-mail preenchido
      setModoCadastro(false)
      setNomeCadastro('')
      setConfirmaSenha('')
      setSenha('')
    } catch (err: unknown) {
      console.error('Falha no cadastro:', err)
      const msg =
        err instanceof Error ? err.message : 'Não foi possível criar a conta. Tente novamente.'
      setErroCadastro(msg)
    } finally {
      setSubmetendo(false)
    }
  }

  const handleRecuperarSenha = async (e: FormEvent) => {
    e.preventDefault()
    if (!emailRecuperacao.trim()) {
      toast({
        variant: 'destructive',
        title: 'Informe o e-mail',
        description: 'Digite o endereço de e-mail associado à sua conta.',
      })
      return
    }

    if (!isEmailCorporativo(emailRecuperacao)) {
      toast({
        variant: 'destructive',
        title: 'E-mail não permitido',
        description: MSG_EMAIL_CORPORATIVO,
      })
      return
    }

    setEnviandoRecuperacao(true)
    try {
      await recuperarSenha(emailRecuperacao.trim())
      toast({
        title: 'E-mail de recuperação enviado',
        description:
          'Instruções para redefinição de senha foram enviadas para o seu e-mail cadastrado.',
      })
      setModalRecuperarAberto(false)
      setEmailRecuperacao('')
    } catch (err: unknown) {
      console.error('Erro na recuperação:', err)
      toast({
        title: 'Solicitação registrada',
        description: 'Se o e-mail estiver cadastrado, um link de recuperação foi enviado.',
      })
      setModalRecuperarAberto(false)
      setEmailRecuperacao('')
    } finally {
      setEnviandoRecuperacao(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-slate-950">
      {/* Painel lateral com o banner institucional (desktop) + faixa superior (mobile) */}
      <div className="relative md:w-[46%] lg:w-[48%] xl:w-[52%] shrink-0 md:min-h-screen overflow-hidden">
        <img
          src={arteClaraPlanner}
          alt="Canteiro de obras e blueprint da identidade Planner Engenharia"
          width={1344}
          height={768}
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        {/* Sobreposição azul/vermelha que mantém a identidade e a legibilidade */}
        <div className="absolute inset-0 bg-gradient-to-tr from-[#c8102e]/55 via-[#0b2a5b]/45 to-[#2196d3]/20 mix-blend-multiply" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff10_1px,transparent_1px),linear-gradient(to_bottom,#ffffff10_1px,transparent_1px)] bg-[size:3rem_3rem] pointer-events-none" />
        <div className="absolute inset-0 md:bg-gradient-to-r md:from-transparent md:to-slate-950/70" />

        <div className="relative h-full flex flex-col justify-between p-6 md:p-10 min-h-[9rem] md:min-h-screen">
          <img
            src={logoPlanner}
            alt="Construtora Planner Engenharia"
            className="h-12 md:h-16 w-auto self-start drop-shadow-lg bg-white/95 rounded-lg px-3 py-1.5"
          />
          <div className="hidden md:block max-w-md">
            <h2 className="text-2xl lg:text-3xl font-bold text-white leading-tight drop-shadow-md">
              Sistema Integrado de Distribuição e Gestão de Obras
            </h2>
            <p className="text-sm lg:text-base text-blue-100/90 mt-3">
              Planejando pra fazer acontecer
            </p>
          </div>
        </div>
      </div>

      {/* Coluna do formulário — versão ESCURA da arte como fundo, com véu para legibilidade */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 md:p-10 relative overflow-hidden">
        <img
          src={arteEscuraPlanner}
          alt=""
          width={1775}
          height={790}
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-right"
        />
        {/* Véu escuro que garante o contraste do e-mail, da senha e do botão */}
        <div className="absolute inset-0 bg-slate-950/75" />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-slate-950/90" />
        {/* Elementos visuais decorativos de engenharia */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff10_1px,transparent_1px),linear-gradient(to_bottom,#ffffff10_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />

        <div className="w-full max-w-md z-10">
          {/* Logo acima do formulário em telas pequenas (no desktop ela já está no painel do banner) */}
          <div className="flex md:hidden justify-center mb-5">
            <img
              src={logoPlanner}
              alt="Construtora Planner Engenharia"
              className="h-11 w-auto bg-white/95 rounded-lg px-3 py-1.5 shadow-lg"
            />
          </div>

          <Card className="border-slate-700/60 bg-slate-900/80 backdrop-blur-md text-white shadow-2xl">
            <CardHeader className="space-y-1 pb-4">
              <CardTitle className="text-lg text-white">
                {modoCadastro ? 'Criar conta' : 'Acessar Plataforma'}
              </CardTitle>
              <CardDescription className="text-slate-400 text-xs">
                {modoCadastro
                  ? 'Primeiro acesso — use seu e-mail corporativo @construtoraplanner.com.br'
                  : 'Entre com seu e-mail corporativo e credenciais de acesso'}
              </CardDescription>
            </CardHeader>

            <form onSubmit={modoCadastro ? handleCadastro : handleSubmit}>
              <CardContent className="space-y-4">
                {(modoCadastro ? erroCadastro : erroLogin) && (
                  <div
                    className="p-3 text-xs bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded-lg flex items-center gap-2"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{modoCadastro ? erroCadastro : erroLogin}</span>
                  </div>
                )}

                {modoCadastro && (
                  <div className="space-y-2">
                    <Label htmlFor="nome" className="text-xs font-medium text-slate-300">
                      Nome completo
                    </Label>
                    <Input
                      id="nome"
                      type="text"
                      autoComplete="name"
                      placeholder="Seu nome completo"
                      value={nomeCadastro}
                      onChange={(e) => setNomeCadastro(e.target.value)}
                      required
                      className="bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-planner-blue"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-xs font-medium text-slate-300">
                    E-mail
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="nome@construtoraplanner.com.br"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="pl-9 bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-planner-blue"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="senha" className="text-xs font-medium text-slate-300">
                      Senha
                    </Label>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailRecuperacao(email)
                        setModalRecuperarAberto(true)
                      }}
                      className="text-xs text-planner-blue hover:text-planner-blue-light underline underline-offset-4"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="senha"
                      type="password"
                      placeholder="••••••••"
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      required
                      className="pl-9 bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-planner-blue"
                    />
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-2.5 border border-slate-700/50 flex items-center gap-2 text-xs text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {modoCadastro ? (
                      <>
                        Cadastro restrito ao domínio <strong>@construtoraplanner.com.br</strong>
                      </>
                    ) : (
                      <>
                        Acesso oficial padrão:{' '}
                        <strong>marlon_martins@construtoraplanner.com.br</strong>
                      </>
                    )}
                  </span>
                </div>
              </CardContent>

              <CardFooter className="flex-col gap-3 pt-2">
                <Button
                  type="submit"
                  className="w-full bg-planner-blue hover:bg-planner-blue-dark text-white font-medium py-2 transition-all flex items-center justify-center gap-2 shadow-lg shadow-planner-blue/20"
                  disabled={submetendo}
                >
                  {modoCadastro ? (
                    submetendo ? (
                      <>Cadastrando...</>
                    ) : (
                      <>
                        Criar conta
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )
                  ) : submetendo ? (
                    <>Autenticando...</>
                  ) : (
                    <>
                      Entrar no Sistema
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setModoCadastro((m) => !m)
                    setErroCadastro(null)
                    setErroLogin(null)
                  }}
                  className="text-xs text-slate-400 hover:text-white underline underline-offset-4 transition-colors"
                >
                  {modoCadastro ? 'Já tenho conta — voltar para o login' : 'Criar conta'}
                </button>
              </CardFooter>
            </form>
          </Card>

          <p className="text-center text-xs text-slate-500 mt-6">
            Construtora Planner Engenharia &copy; {new Date().getFullYear()} &bull; Gestão de Obras
            por Região
          </p>
        </div>
      </div>

      {/* Modal de Recuperação de Senha */}
      <Dialog open={modalRecuperarAberto} onOpenChange={setModalRecuperarAberto}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white text-base">Recuperar Senha</DialogTitle>
            <DialogDescription className="text-slate-400 text-xs">
              Digite seu e-mail cadastrado. Enviaremos um link seguro para você redefinir a sua
              senha.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRecuperarSenha} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="recup-email" className="text-xs text-slate-300">
                E-mail para envio
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  id="recup-email"
                  type="email"
                  placeholder="seu.email@construtoraplanner.com.br"
                  value={emailRecuperacao}
                  onChange={(e) => setEmailRecuperacao(e.target.value)}
                  required
                  className="pl-9 bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <DialogFooter className="flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalRecuperarAberto(false)}
                className="border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={enviandoRecuperacao}
                className="bg-planner-blue hover:bg-planner-blue-dark text-white"
              >
                {enviandoRecuperacao ? 'Enviando...' : 'Enviar Link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
