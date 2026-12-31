import { useTexts } from '../i18n'
import { copy } from '../lib/clipboard'
import { Icon } from './Icon'

export function CopyAddress({ address, boxed }: { address: string; boxed?: boolean }) {
  const t = useTexts()
  return (
    <button type="button" className={`endereco ${boxed ? 'flex! max-w-full bg-asa' : ''}`} title={t.common.copyProjectAddress} onClick={() => void copy(address, 'address')}>
      <span className="so-leitor">{t.common.copyProjectAddress}</span>
      <code>{address}</code>
      <Icon name="copy" />
    </button>
  )
}
