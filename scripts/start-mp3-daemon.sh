#!/usr/bin/env bash
#
# Надёжный запускатель генерации MP3 в фоне (настоящий daemon).
# Использует двойной fork + setsid для полной изоляции от родительской shell-сессии.
# Это гарантирует, что процесс выживет даже если bash-команда, запустившая его, будет убита.
#
set -euo pipefail

cd /home/z/my-project

LOG="upload/mp3-generation.log"
PIDFILE="upload/mp3-generation.pid"

# Удаляем старые
rm -f "$LOG" "$PIDFILE"

# Двойной fork — классический Unix daemon
# Первый fork: родитель выходит, ребёнок продолжает
# setsid: ребёнок становится session leader (отвязка от терминала)
# Второй fork: внук работает, не будучи session leader (не может получить TTY)
python3.13 - <<'PYTHON_DAEMON' &
import os, sys, time

# Двойной fork
if os.fork() > 0:
    # Родитель — выходим немедленно
    os._exit(0)

# Теперь мы в ребёнке. Отвязываемся от терминала.
os.setsid()

# Второй fork
if os.fork() > 0:
    os._exit(0)

# Внук — настоящий daemon. Перенаправляем stdio.
sys.stdout.flush()
sys.stderr.flush()
log_fd = os.open('/home/z/my-project/upload/mp3-generation.log',
                 os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
os.dup2(log_fd, 1)  # stdout
os.dup2(log_fd, 2)  # stderr
log_fd2 = os.open('/dev/null', os.O_RDONLY)
os.dup2(log_fd2, 0)  # stdin

# Записываем PID
with open('/home/z/my-project/upload/mp3-generation.pid', 'w') as f:
    f.write(str(os.getpid()))

# Сбрасываем буферы
sys.stdout = os.fdopen(1, 'w', buffering=1)
sys.stderr = os.fdopen(2, 'w', buffering=1)

print(f"=== Daemon started PID={os.getpid()} at {time.strftime('%H:%M:%S')} ===", flush=True)

# Заменяем процесс на python с генерацией
os.execv('/usr/bin/python3.13', [
    'python3.13',
    '/home/z/my-project/scripts/generate-mp3-edge.py',
    'all',
])
PYTHON_DAEMON

# Родительский bash ждёт первого fork (он сразу выйдет)
wait $! 2>/dev/null || true

sleep 2
if [ -f "$PIDFILE" ]; then
    PID=$(cat "$PIDFILE")
    echo "✓ Daemon запущен, PID=$PID"
    echo "  Лог: $LOG"
else
    echo "⚠ PID-файл ещё не создан — daemon мог стартовать с задержкой"
    echo "  Проверьте лог через несколько секунд: tail -f $LOG"
fi
