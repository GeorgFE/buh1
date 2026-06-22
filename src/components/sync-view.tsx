'use client'

import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useConfirm } from '@/components/confirm-dialog'
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  Copy,
  Check,
  FileDown,
  FileUp,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  KeyRound,
  Info,
  Sparkles,
  Server,
  RefreshCw,
  Link2,
  Loader2,
} from 'lucide-react'
import {
  generateToken,
  restoreFromToken,
  downloadTokenFile,
  readTokenFromFile,
  getCurrentSummary,
  type RestoreResult,
} from '@/lib/sync-data'
import {
  uploadProgress,
  downloadProgress,
  updateCloudProgress,
  getCloudSyncInfo,
  clearSyncCode,
} from '@/lib/cloud-sync'

export function SyncView() {
  const { confirm, dialogElement } = useConfirm()
  const [token, setToken] = useState('')
  const [restoreInput, setRestoreInput] = useState('')
  const [copied, setCopied] = useState(false)
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null)
  const [summary, setSummary] = useState(() => getCurrentSummary())
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Cloud sync state
  const [cloudInfo, setCloudInfo] = useState({ hasCode: false, syncCode: null as string | null })
  const [cloudCodeInput, setCloudCodeInput] = useState('')
  const [cloudStatus, setCloudStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message: string }>({ type: 'idle', message: '' })
  const [cloudAction, setCloudAction] = useState<'upload' | 'download' | 'update' | null>(null)

  // Обновляем summary и cloud info при монтировании (на сервере пусто, на клиенте — реальные данные)
  useEffect(() => {
    setSummary(getCurrentSummary())
    setCloudInfo(getCloudSyncInfo())
  }, [])

  const handleGenerate = () => {
    const t = generateToken()
    setToken(t)
    setSummary(getCurrentSummary())
    setCopied(false)
  }

  const handleCopy = async () => {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Фолбэк: выделяем текст в textarea
      const ta = document.getElementById('sync-token-out') as HTMLTextAreaElement | null
      if (ta) {
        ta.select()
        document.execCommand('copy')
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }
  }

  const handleDownload = () => {
    if (!token) return
    downloadTokenFile(token)
  }

  const handleRestore = () => {
    if (!restoreInput.trim()) {
      setRestoreResult({ ok: false, error: 'Вставьте токен в поле выше' })
      return
    }
    confirm({
      title: 'Восстановить прогресс из токена?',
      description: 'Текущие данные будут заменены. Рекомендуем сначала сгенерировать новый токен для резервной копии.',
      confirmText: 'Восстановить',
      variant: 'destructive',
      onConfirm: () => {
        const result = restoreFromToken(restoreInput)
        setRestoreResult(result)
        if (result.ok) {
          setSummary(getCurrentSummary())
          setRestoreInput('')
          setTimeout(() => window.location.reload(), 1500)
        }
      },
    })
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const t = await readTokenFromFile(file)
      setRestoreInput(t)
      setRestoreResult(null)
    } catch (err) {
      setRestoreResult({ ok: false, error: 'Не удалось прочитать файл: ' + (err as Error).message })
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // ====== Cloud sync handlers ======
  const handleCloudUpload = async () => {
    setCloudAction('upload')
    setCloudStatus({ type: 'loading', message: 'Загружаем прогресс в облако...' })
    const result = await uploadProgress()
    if (result.ok) {
      setCloudInfo(getCloudSyncInfo())
      setCloudStatus({ type: 'success', message: `Прогресс загружен! Ваш код: ${result.syncCode}` })
    } else {
      setCloudStatus({ type: 'error', message: result.error })
    }
    setCloudAction(null)
  }

  const handleCloudDownload = async () => {
    if (!cloudCodeInput.trim()) {
      setCloudStatus({ type: 'error', message: 'Введите 8-символьный код' })
      return
    }
    confirm({
      title: 'Скачать прогресс из облака?',
      description: 'Текущие локальные данные будут заменены данными из облака. Рекомендуем сначала создать резервную копию токеном.',
      confirmText: 'Скачать и заменить',
      variant: 'destructive',
      onConfirm: async () => {
        setCloudAction('download')
        setCloudStatus({ type: 'loading', message: 'Скачиваем прогресс из облака...' })
        const result = await downloadProgress(cloudCodeInput)
        if (result.ok) {
          setCloudInfo(getCloudSyncInfo())
          setCloudStatus({ type: 'success', message: `Прогресс восстановлен! Код: ${result.syncCode}` })
          setCloudCodeInput('')
          setTimeout(() => window.location.reload(), 1500)
        } else {
          setCloudStatus({ type: 'error', message: result.error })
        }
        setCloudAction(null)
      },
    })
  }

  const handleCloudUpdate = async () => {
    setCloudAction('update')
    setCloudStatus({ type: 'loading', message: 'Обновляем облачную запись...' })
    const result = await updateCloudProgress()
    if (result.ok) {
      setCloudStatus({ type: 'success', message: `Облако обновлено! Код: ${result.syncCode}` })
    } else {
      setCloudStatus({ type: 'error', message: result.error })
      setCloudInfo(getCloudSyncInfo())
    }
    setCloudAction(null)
  }

  const handleCloudUnlink = () => {
    confirm({
      title: 'Отвязать облачный код?',
      description: 'Локальный код будет забыт, но облачная запись останется. Вы сможете снова привязать этот же код позже.',
      confirmText: 'Отвязать',
      variant: 'destructive',
      onConfirm: () => {
        clearSyncCode()
        setCloudInfo(getCloudSyncInfo())
        setCloudStatus({ type: 'idle', message: '' })
      },
    })
  }

  return (
    <div className="space-y-6">
      {/* Интро */}
      <Card className="bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/30 border-violet-200 dark:border-violet-900">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="bg-violet-500 text-white rounded-full p-2 flex-shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-violet-900 dark:text-violet-100 mb-1">Зачем нужен токен</h3>
              <p className="text-sm text-violet-800 dark:text-violet-200 leading-relaxed">
                Прогресс хранится только в этом браузере. Если вы очистите кэш, смените устройство или откроете сайт в режиме инкогнито — всё пропадёт.
                Токен — это «цифровая подпись» вашего прогресса: один короткий код, в котором зашифрованы все ответы, избранное, ошибки и настройки.
                Сгенерируйте его, сохраните (скопируйте или скачайте файл), а на новом устройстве вставьте — и весь прогресс восстановится.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Текущее состояние */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Info className="w-4 h-4 text-muted-foreground" />
            Текущий прогресс в этом браузере
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <StatBox label="Изучено карточек" value={summary.cards} color="text-emerald-600" />
            <StatBox label="Накоплено XP" value={summary.xp} color="text-amber-600" />
            <StatBox label="Серия дней" value={summary.streak} color="text-orange-600" />
            <StatBox label="В избранном" value={summary.favorites} color="text-violet-600" />
            <StatBox label="Ошибок в работе" value={summary.mistakes} color="text-red-600" />
            <StatBox label="Дней с занятиями" value={summary.studiedDates} color="text-sky-600" />
          </div>
        </CardContent>
      </Card>

      {/* Секция экспорта */}
      <Card className="border-emerald-200 dark:border-emerald-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CloudUpload className="w-5 h-5 text-emerald-600" />
            Сохранить прогресс — получить токен
          </CardTitle>
          <CardDescription>
            Нажмите «Сгенерировать токен», затем скопируйте его или скачайте в файл. Храните токен в надёжном месте (заметки, мессенджер, облако).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!token ? (
            <Button onClick={handleGenerate} size="lg" className="w-full">
              <KeyRound className="w-4 h-4 mr-2" />
              Сгенерировать токен
            </Button>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-muted-foreground uppercase tracking-wide">Ваш токен (готов к копированию)</label>
                  <Badge variant="outline" className="text-xs">{token.length} символов</Badge>
                </div>
                <Textarea
                  id="sync-token-out"
                  value={token}
                  readOnly
                  className="font-mono text-xs h-32 resize-none break-all"
                  onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                />
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  Сгенерирован: {new Date().toLocaleString('ru-RU')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleCopy} variant="default">
                  {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                  {copied ? 'Скопировано!' : 'Копировать токен'}
                </Button>
                <Button onClick={handleDownload} variant="outline">
                  <FileDown className="w-4 h-4 mr-2" />
                  Скачать .txt файл
                </Button>
                <Button onClick={handleGenerate} variant="ghost">
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Сгенерировать заново
                </Button>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                <p className="text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Важно:</strong> токен = ключ к вашим данным. Не публикуйте его в открытых местах.
                    Если кто-то введёт ваш токен у себя — он получит копию вашего прогресса (но не сможет изменить оригинал).
                  </span>
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Separator />

      {/* Секция импорта */}
      <Card className="border-sky-200 dark:border-sky-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CloudDownload className="w-5 h-5 text-sky-600" />
            Восстановить прогресс по токену
          </CardTitle>
          <CardDescription>
            Вставьте токен в поле ниже или загрузите .txt файл. Текущие данные будут заменены на данные из токена.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground uppercase tracking-wide mb-2 block">Вставьте токен сюда</label>
            <Textarea
              value={restoreInput}
              onChange={(e) => { setRestoreInput(e.target.value); setRestoreResult(null) }}
              placeholder="Вставьте сюда токен (длинная строка символов)..."
              className="font-mono text-xs h-28 resize-none break-all"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs text-muted-foreground">или</span>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
              <FileUp className="w-4 h-4 mr-2" />
              Загрузить из .txt файла
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          <Button
            onClick={handleRestore}
            disabled={!restoreInput.trim()}
            size="lg"
            className="w-full"
          >
            <CloudDownload className="w-4 h-4 mr-2" />
            Восстановить прогресс
          </Button>

          {restoreResult && (
            <div className={`p-4 rounded-lg border-2 ${restoreResult.ok ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-red-300 bg-red-50 dark:bg-red-950/30'}`}>
              {restoreResult.ok ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                    <CheckCircle2 className="w-5 h-5" />
                    Прогресс восстановлен!
                  </div>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    Страница перезагрузится автоматически через пару секунд...
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-3">
                    <MiniStat label="Карточек" value={restoreResult.summary.cards} />
                    <MiniStat label="XP" value={restoreResult.summary.xp} />
                    <MiniStat label="В избранном" value={restoreResult.summary.favorites} />
                    <MiniStat label="Ошибок" value={restoreResult.summary.mistakes} />
                    <MiniStat label="Дней занятий" value={restoreResult.summary.studiedDates} />
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-red-700 dark:text-red-300">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium">Не удалось восстановить</div>
                    <div className="text-xs mt-1">{restoreResult.error}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cloud sync section (server-side, 8-char code) */}
      <Card className="border-violet-200 dark:border-violet-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="w-5 h-5 text-violet-600" />
            Облачная синхронизация
            {cloudInfo.hasCode && (
              <Badge variant="secondary" className="ml-auto text-xs">
                <Link2 className="w-3 h-3 mr-1" />
                Код: <span className="font-mono ml-1">{cloudInfo.syncCode}</span>
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            Альтернатива токену: 8-символьный код вместо длинной строки. Прогресс хранится на сервере, доступен с любого устройства по коду.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cloudInfo.hasCode ? (
            <>
              <div className="p-3 rounded-lg bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-xs text-muted-foreground uppercase tracking-wide">Ваш облачный код</div>
                    <div className="text-2xl font-mono font-bold text-violet-700 dark:text-violet-300 tracking-wider mt-0.5">
                      {cloudInfo.syncCode}
                    </div>
                  </div>
                  <Button
                    onClick={handleCloudUnlink}
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                  >
                    <RotateCcw className="w-3 h-3 mr-1" />
                    Отвязать
                  </Button>
                </div>
              </div>
              <Button
                onClick={handleCloudUpdate}
                disabled={cloudAction !== null}
                size="lg"
                className="w-full bg-violet-600 hover:bg-violet-700"
              >
                {cloudAction === 'update' ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Обновить данные в облаке
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={handleCloudUpload}
                disabled={cloudAction !== null}
                size="lg"
                className="w-full bg-violet-600 hover:bg-violet-700"
              >
                {cloudAction === 'upload' ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <CloudUpload className="w-4 h-4 mr-2" />
                )}
                Загрузить прогресс в облако
              </Button>
              <Separator />
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wide mb-2 block">
                  Или введите существующий код для скачивания
                </label>
                <div className="flex gap-2">
                  <Input
                    value={cloudCodeInput}
                    onChange={(e) => { setCloudCodeInput(e.target.value.toUpperCase()); setCloudStatus({ type: 'idle', message: '' }) }}
                    placeholder="ABCD1234"
                    className="font-mono text-lg tracking-wider text-center uppercase"
                    maxLength={8}
                  />
                  <Button
                    onClick={handleCloudDownload}
                    disabled={cloudAction !== null || cloudCodeInput.length !== 8}
                  >
                    {cloudAction === 'download' ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <CloudDownload className="w-4 h-4 mr-2" />
                    )}
                    Скачать
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  Код состоит из 8 символов (A–Z, 2–9, без похожих 0/O/1/I).
                </p>
              </div>
            </>
          )}

          {cloudStatus.type !== 'idle' && (
            <div className={`p-3 rounded-lg border-2 ${
              cloudStatus.type === 'loading' ? 'border-violet-300 bg-violet-50 dark:bg-violet-950/30'
              : cloudStatus.type === 'success' ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'
              : 'border-red-300 bg-red-50 dark:bg-red-950/30'
            }`}>
              <div className={`flex items-start gap-2 text-sm ${
                cloudStatus.type === 'loading' ? 'text-violet-700 dark:text-violet-300'
                : cloudStatus.type === 'success' ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-red-700 dark:text-red-300'
              }`}>
                {cloudStatus.type === 'loading' && <Loader2 className="w-4 h-4 flex-shrink-0 mt-0.5 animate-spin" />}
                {cloudStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                {cloudStatus.type === 'error' && <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                <span>{cloudStatus.message}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Подсказки */}
      <Card className="bg-muted/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Советы
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2 leading-relaxed">
          <p>• <strong>Регулярно создавайте новый токен</strong> после важных сессий — так в нём будут ваши последние ответы и избранное.</p>
          <p>• <strong>Храните токен в нескольких местах</strong>: заметки телефона + мессенджер "в избранных" + облако.</p>
          <p>• <strong>Токен можно использовать бесконечно</strong> на любом количестве устройств. Он только восстанавливает снимок, не синхронизирует изменения в реальном времени.</p>
          <p>• <strong>Облачный код удобнее</strong>: 8 символов вместо длинной строки. Но требует подключения к интернету.</p>
          <p>• <strong>Если что-то пошло не так</strong>: на старом устройстве всегда можно сгенерировать токен заново — там данные не стираются при экспорте.</p>
        </CardContent>
      </Card>
      {dialogElement}
    </div>
  )
}

function StatBox({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="p-3 rounded-lg bg-muted/40 border">
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-3 py-1.5 rounded bg-white dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900">
      <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{value}</div>
    </div>
  )
}

