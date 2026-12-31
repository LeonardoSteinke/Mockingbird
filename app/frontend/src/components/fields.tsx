import { useState, type ComponentProps, type ReactNode } from 'react'
import { useTexts } from '../i18n'
import { describedBy } from '../lib/forms'

type FieldProps = Omit<ComponentProps<'input'>, 'id'> & {
  id: string
  label: ReactNode
  hint?: string
  error?: string | null
  mono?: boolean
  /** Botão dentro do campo, à direita. */
  inside?: ReactNode
}

export function Field({ id, label, hint, error, mono, inside, className = '', ...input }: FieldProps) {
  const control = (
    <input {...input} id={id} className={`c ${mono ? 'mono' : ''}`} aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined} />
  )
  return (
    <div className={`campo ${className}`}>
      <label htmlFor={id}>{label}</label>
      {inside ? <div className="senha">{control}{inside}</div> : control}
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  )
}

export function FieldNotes({ id, hint, error }: { id: string; hint?: string; error?: string | null }) {
  return (
    <>
      {hint && <span className="dica" id={`${id}-dica`}>{hint}</span>}
      {error && <span className="erro-texto" id={`${id}-erro`}>{error}</span>}
    </>
  )
}

export function PasswordField(props: Omit<FieldProps, 'inside' | 'type'>) {
  const t = useTexts()
  const [shown, setShown] = useState(false)
  return (
    <Field
      {...props} type={shown ? 'text' : 'password'} autoCapitalize="off" spellCheck={false}
      inside={<button type="button" className="b" aria-pressed={shown} aria-controls={props.id} onClick={() => setShown(!shown)}>{shown ? t.sign.hide : t.sign.show}</button>}
    />
  )
}

/** Escolha entre poucas opções, todas à vista. */
export function Choice<T extends string>({ name, legend, value, options, onChange, children }: {
  name: string; legend: string; value: T; options: [T, string][]; onChange: (value: T) => void; children?: ReactNode
}) {
  return (
    <fieldset className="bloco min-w-0 justify-items-start">
      <legend className="rotulo pb-1">{legend}</legend>
      <div className="opcoes">
        {options.map(([option, label]) => (
          <label key={option}>
            <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} />{label}
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  )
}
