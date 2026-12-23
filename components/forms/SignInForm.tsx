import { Eye, EyeOff } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { SpinnerDots } from "@/components/ui/spinner-dots"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/reui/form"
import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
import { createSupabaseBrowser } from "@/lib/supabase/browser"
import { Separator } from "@/components/reui/separator"
// import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import type { UseFormReturn } from "react-hook-form"
import { loginFormData } from "@/lib/validations/validationForms"
import { GOOGLE_CALENDAR_SCOPES } from "@/lib/googleOAuth"

interface SignInFormProps {
  form: UseFormReturn<loginFormData>;
  errors: Record<string, string>;
  isRedirecting?: boolean;
  onSubmit: (data: loginFormData) => void | Promise<void>;
}

export function SignInForm({
  className,
  form,
  errors,
  isRedirecting = false,
  onSubmit,
  ...divProps
}: Omit<React.ComponentProps<"form">, "onSubmit"> & SignInFormProps) {
  const [showPassword, setShowPassword] = useState(false);

  const handleGoogleSignIn = async () => {
    const supabase = createSupabaseBrowser();
    if (!supabase) return;

    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: GOOGLE_CALENDAR_SCOPES,
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn("flex flex-col gap-6", className)} 
        {...divProps}
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/"
              className="flex flex-col items-center gap-2 font-medium"
            >
              <Image
                src="/corretor-studio-icon.svg"
                alt="Corretor Studio"
                width={52}
                height={52}
                className="h-20 w-20"
                priority
              />
              <span className="sr-only">Corretor Studio</span>
            </Link>
            <h1 className="text-xl font-bold">Bem-vindo ao Corretor Studio</h1>
          </div>
          <div className="flex flex-col gap-6">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="grid gap-2">
                  <FormLabel>E-mail</FormLabel>
                  <FormControl>
                    <Input placeholder="email@exemplo.com" {...field} className="border-2 border-gray-300 rounded-md p-2"/>
                  </FormControl>
                  <FormMessage className="text-red-500">{errors.email}</FormMessage>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <FormLabel>Senha</FormLabel>
                    <Link 
                      href="/forgot-password" 
                      className="inline-flex items-center text-sm text-primary hover:underline underline-offset-4 max-lg:min-h-11"
                    >
                      Esqueci minha senha
                    </Link>
                  </div>
                  <FormControl>
                    <div className="relative">
                      <Input 
                        type={showPassword ? "text" : "password"} 
                        {...field} 
                        className="border-2 border-gray-300 rounded-md p-2 pr-10" 
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-0 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-gray-500 hover:text-gray-700 max-lg:size-11"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage className="text-red-500">{errors.password || errors.apiError}</FormMessage>
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="w-full cursor-pointer text-lg font-medium max-lg:h-11"
              disabled={!form.formState.isValid || form.formState.isSubmitting || isRedirecting}
            >
              {form.formState.isSubmitting || isRedirecting ? (
                <>
                  Entrando
                  <SpinnerDots className="mt-2" />
                </>
              ) : (
                "Entrar"
              )}
            </Button>
          </div>
          <div className="flex items-center gap-4">
            <Separator className="flex-1 shrink w-auto h-px bg-[var(--border)] opacity-60" />
            <span className="text-xs text-muted-foreground">Ou continue com</span>
            <Separator className="flex-1 shrink w-auto h-px bg-[var(--border)] opacity-60" />
          </div>
          <div className="grid gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleGoogleSignIn}
              className="w-full flex justify-center items-center gap-2 cursor-pointer text-sm font-medium max-lg:h-11"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-4 w-4">
              <path
                d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                fill="currentColor"
              />
              </svg>
              Continuar com Google
            </Button>
          </div>
        </div>
      </form>
    </Form>

    // TODO: Criar os links de Terms of Service e Privacy Policy
    // <div className="text-balance text-center text-xs text-muted-foreground [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-primary  ">
    //   By clicking continue, you agree to our <a href="#">Terms of Service</a>{" "}
    //   and <a href="#">Privacy Policy</a>.
    // </div>
  )
}
