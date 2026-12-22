import LoginForm from '../components/auth/LoginForm'
import type { LoggedInUser } from '../types/auth'

interface LoginPageProps {
  onLoginSuccess: (user: LoggedInUser) => void
}

const FEATURES = [
  'Centralize every support ticket in one inbox',
  'Assign, prioritize, and track resolution status',
  'Get real-time updates for your whole team',
]

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
     
      <section className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        
        <div className="absolute -right-32 -top-32 size-96 rounded-full bg-blue-500/25 blur-3xl" />
        <div className="absolute -bottom-40 -left-32 size-96 rounded-full bg-indigo-500/20 blur-3xl" />
       
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] bg-size-[24px_24px]" />


        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-linear-to-br from-blue-500 to-indigo-600 text-lg font-bold text-white shadow-lg shadow-blue-500/30">
            H
          </div>
          <span className="text-lg font-semibold tracking-tight text-white">
            Helpdesk
          </span>
        </div>

        
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight text-white">
            Support that works as hard as you do.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-300">
            Track tickets, collaborate with your team, and resolve issues
            faster — all in one place.
          </p>

          <ul className="mt-8 space-y-4">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-blue-300">
                  <svg
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="size-3"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 0 1 1.4-1.4L8.5 12l6.8-6.7a1 1 0 0 1 1.4 0Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </span>
                <span className="text-sm leading-6 text-slate-300">
                  {feature}
                </span>
              </li>
            ))}
          </ul>
        </div>

       
        <p className="relative text-xs text-slate-500">
          © {new Date().getFullYear()} Helpdesk. All rights reserved.
        </p>
      </section>

     
      <section className="flex items-center justify-center bg-slate-50 p-5 sm:p-10">
        <div className="w-full max-w-md">
         
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex size-11 items-center justify-center rounded-xl bg-linear-to-br from-blue-500 to-indigo-600 text-lg font-bold text-white shadow-lg shadow-blue-500/30">
              H
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Helpdesk
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-slate-200/50 sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
              Welcome back
            </p>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Sign in
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Enter your credentials to access your helpdesk dashboard.
            </p>

            <LoginForm onLoginSuccess={onLoginSuccess} />
          </div>

          <p className="mt-6 text-center text-xs leading-5 text-slate-400">
            Secure access to your organization's helpdesk.
          </p>
        </div>
      </section>
    </main>
  )
}