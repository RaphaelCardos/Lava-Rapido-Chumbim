// Ícones: os mesmos do app de celular (Ionicons).
// Importamos só os que o site usa, para o site continuar leve.
// Para um serviço usar outro ícone: adicione o import aqui e coloque o nome na tabela "servicos".
import {
  addCircleOutline,
  alertCircleOutline,
  alertOutline,
  arrowDown,
  arrowForward,
  arrowUndoOutline,
  briefcase,
  brushOutline,
  calendar,
  calendarClearOutline,
  calendarOutline,
  callOutline,
  cardOutline,
  carOutline,
  carSportOutline,
  cashOutline,
  checkmark,
  checkmarkCircleOutline,
  chevronBack,
  chevronDown,
  chevronForward,
  chevronUp,
  closeCircleOutline,
  colorWandOutline,
  constructOutline,
  copyOutline,
  createOutline,
  diamondOutline,
  eyeOffOutline,
  eyeOutline,
  flashOutline,
  home,
  leafOutline,
  location,
  lockClosedOutline,
  logInOutline,
  logOutOutline,
  logoWhatsapp,
  moonOutline,
  openOutline,
  partlySunnyOutline,
  peopleOutline,
  personCircle,
  personOutline,
  personRemoveOutline,
  phonePortraitOutline,
  pricetagOutline,
  pricetagsOutline,
  qrCodeOutline,
  saveOutline,
  searchOutline,
  shieldCheckmarkOutline,
  snowOutline,
  sparklesOutline,
  starOutline,
  statsChartOutline,
  sunnyOutline,
  thumbsUpOutline,
  timeOutline,
  trashOutline,
  walletOutline,
  water,
  waterOutline,
} from 'ionicons/icons'

const ICONES: Record<string, string> = {
  addCircleOutline, alertCircleOutline, alertOutline, arrowDown, arrowForward, arrowUndoOutline,
  briefcase, brushOutline, calendar, calendarClearOutline, calendarOutline, callOutline,
  cardOutline, carOutline, carSportOutline, cashOutline, checkmark, checkmarkCircleOutline,
  chevronBack, chevronDown, chevronForward, chevronUp, closeCircleOutline, colorWandOutline,
  constructOutline, copyOutline, createOutline, diamondOutline, eyeOffOutline, eyeOutline,
  flashOutline, home, leafOutline, location, lockClosedOutline, logInOutline, logOutOutline,
  logoWhatsapp, moonOutline, openOutline, partlySunnyOutline, peopleOutline, personCircle,
  personOutline, personRemoveOutline, phonePortraitOutline, pricetagOutline, pricetagsOutline,
  qrCodeOutline, saveOutline, searchOutline, shieldCheckmarkOutline, snowOutline, sparklesOutline,
  starOutline, statsChartOutline, sunnyOutline, thumbsUpOutline, timeOutline, trashOutline, walletOutline, water,
  waterOutline,
  // O Ionicons não tem moto: este é desenhado aqui (mesmo tamanho 512x512 dos outros).
  moto:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' +
    '<circle cx="112" cy="352" r="64" fill="none" stroke-width="32"/><circle cx="400" cy="352" r="64" fill="none" stroke-width="32"/>' +
    '<circle cx="112" cy="352" r="16"/><circle cx="400" cy="352" r="16"/><path d="M64 248h144l32-40h88l24 40-40 88H208l-48-56H64z"/>' +
    '<path d="M112 352l96-24M400 352l-64-176m-32-8h56" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/></svg>',
}

/** "car-sport-outline" (nome usado no app e no banco) -> "carSportOutline" (nome no pacote ionicons). */
const paraCamelCase = (nome: string) => nome.replace(/-([a-z])/g, (_, letra: string) => letra.toUpperCase())

// Os ícones "outline" do pacote só têm contorno quando usados dentro do componente <ion-icon>,
// que aplica um CSS com essas duas classes. Como usamos o SVG direto, colocamos esse CSS dentro dele.
const ESTILO_DO_IONICONS =
  '<style>.ionicon-fill-none{fill:none}.ionicon-stroke-width{stroke-width:32px}</style>'
const prontos = new Map<string, string>()

function svgPronto(nome: string): string {
  const chave = ICONES[paraCamelCase(nome)] ? paraCamelCase(nome) : 'carOutline'
  let pronto = prontos.get(chave)
  if (!pronto) {
    const original = ICONES[chave]
    const svg = original
      .slice(original.indexOf(',') + 1)
      .replace('<svg ', "<svg fill='black' stroke='black' ")
      .replace(/(<svg[^>]*>)/, `$1${ESTILO_DO_IONICONS}`)
    pronto = `data:image/svg+xml,${encodeURIComponent(svg)}`
    prontos.set(chave, pronto)
  }
  return pronto
}

/**
 * Desenha um ícone na cor do texto em volta (currentColor).
 * O SVG vira uma "máscara" de um quadrado pintado, assim dá para trocar a cor só com CSS.
 */
export function Icone({ nome, tamanho = 20, rotulo }: { nome: string; tamanho?: number; rotulo?: string }) {
  const svg = svgPronto(nome)
  return (
    <span
      className="icone"
      role={rotulo ? 'img' : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
      style={{ width: tamanho, height: tamanho, maskImage: `url("${svg}")`, WebkitMaskImage: `url("${svg}")` }}
    />
  )
}
