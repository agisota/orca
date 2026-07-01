// Why: local PTYs and the daemon/SSH path must use identical ZDOTDIR discovery;
// small drift here breaks different terminal transports in different ways.

function quotePosixSingle(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export function getZshEnvTemplate(zshDir: string, headerPrefix = ''): string {
  const header = headerPrefix
    ? `Rox ${headerPrefix} zsh shell-ready wrapper`
    : 'Rox zsh shell-ready wrapper'
  return `# ${header}
_rox_spawn_orig_zdotdir="\${ROX_ORIG_ZDOTDIR:-}"
_rox_user_zdotdir="\${_rox_spawn_orig_zdotdir:-$HOME}"
_rox_zshenv_source_dir="\${ROX_ZSHENV_SOURCE_DIR:-$HOME}"
_rox_zshenv_path=""
unset ROX_ZSHENV_SOURCE_DIR

# Normalize fallback and source roots before reading user .zshenv so nested
# Rox PTYs never source another Rox wrapper recursively.
while [[ "\${_rox_user_zdotdir}" == */ ]]; do
  _rox_user_zdotdir="\${_rox_user_zdotdir%/}"
done
case "\${_rox_user_zdotdir}" in
  ""|*/shell-ready/zsh) _rox_user_zdotdir="$HOME" ;;
esac
while [[ "\${_rox_zshenv_source_dir}" == */ ]]; do
  _rox_zshenv_source_dir="\${_rox_zshenv_source_dir%/}"
done
case "\${_rox_zshenv_source_dir}" in
  ""|*/shell-ready/zsh) _rox_zshenv_source_dir="$HOME" ;;
esac

# Why: source at wrapper top level, not in a function/subshell, so .zshenv
# exports, functions, path/fpath typesets, and zsh options keep normal scope.
unset ZDOTDIR
if [[ -n "\${_rox_zshenv_source_dir:-}" && -f "\${_rox_zshenv_source_dir}/.zshenv" ]]; then
  _rox_zshenv_path="\${_rox_zshenv_source_dir}/.zshenv"
fi
if [[ -n "\${_rox_zshenv_path:-}" ]]; then
  source "\${_rox_zshenv_path}"
fi

_rox_discovered_zdotdir="\${ZDOTDIR:-}"

while [[ "\${_rox_discovered_zdotdir}" == */ ]]; do
  _rox_discovered_zdotdir="\${_rox_discovered_zdotdir%/}"
done

case "\${_rox_discovered_zdotdir}" in
  *[![:space:]]*) ;;
  *) _rox_discovered_zdotdir="" ;;
esac

if [[ -n "\${_rox_discovered_zdotdir}" && ! -d "\${_rox_discovered_zdotdir}" ]]; then
  [[ "\${ROX_DEBUG:-0}" == "1" ]] && echo "[rox-shell-ready] Discovered ZDOTDIR '\${_rox_discovered_zdotdir}' does not exist, falling back" >&2
  _rox_discovered_zdotdir=""
fi

export ROX_ORIG_ZDOTDIR="\${_rox_discovered_zdotdir:-\${_rox_user_zdotdir:-$HOME}}"

while [[ "\${ROX_ORIG_ZDOTDIR}" == */ ]]; do
  ROX_ORIG_ZDOTDIR="\${ROX_ORIG_ZDOTDIR%/}"
done

case "\${ROX_ORIG_ZDOTDIR}" in
  ""|*/shell-ready/zsh) export ROX_ORIG_ZDOTDIR="$HOME" ;;
esac

export ZDOTDIR=${quotePosixSingle(zshDir)}
unset _rox_spawn_orig_zdotdir _rox_user_zdotdir _rox_zshenv_source_dir _rox_zshenv_path _rox_discovered_zdotdir
`
}

export function getZshStartupFileSourceBlock(options: {
  fileName: '.zprofile' | '.zshrc' | '.zlogin'
  homeExpression?: string
  interactiveOnly?: boolean
  skipWhenHomeIsCurrentZdotdir?: boolean
}): string {
  const homeExpression = options.homeExpression ?? '"${ROX_ORIG_ZDOTDIR:-$HOME}"'
  const checks = [
    options.skipWhenHomeIsCurrentZdotdir ? '"$_rox_home" != "$ZDOTDIR"' : null,
    options.interactiveOnly ? '-o interactive' : null,
    `-f "$_rox_home/${options.fileName}"`
  ].filter(Boolean)

  return `_rox_home=${homeExpression}
case "\${_rox_home%/}" in
  */shell-ready/zsh) _rox_home="$HOME" ;;
esac
if [[ ${checks.join(' && ')} ]]; then
  _rox_wrapper_zdotdir="$ZDOTDIR"
  # Why: user startup files resolve plugin/config paths from their own ZDOTDIR;
  # Rox restores its wrapper dir afterward so zsh still loads wrapper files.
  export ZDOTDIR="$_rox_home"
  source "$_rox_home/${options.fileName}"
  export ZDOTDIR="$_rox_wrapper_zdotdir"
  unset _rox_wrapper_zdotdir
fi
`
}

// Why: zsh precmd fires before zle switches the PTY into line-editing mode,
// so the marker must be emitted from zle-line-init. Registering it through
// add-zle-hook-widget is unsafe: the azhw dispatcher aborts its hook chain
// when an earlier hook exits non-zero, and a pre-existing raw user widget
// (e.g. oh-my-zsh vi-mode without VI_MODE_SET_CURSOR) is preserved as the
// first hook and fails — silently suppressing the marker and stalling every
// startup command on the pre-ready timeout. Instead, own zle-line-init: emit
// the marker first, then chain to whatever widget was installed before.
export function getZshShellReadyMarkerRegistrationBlock(escapedMarker: string): string {
  return `if [[ "\${ROX_SHELL_READY_MARKER:-0}" == "1" ]]; then
  # Why: capture the prior zle-line-init so the marker chains to it. On a
  # re-source we are already the bound widget, so keep the function captured
  # the first time instead of clobbering it to empty (which would silently
  # drop the user's widget on every prompt after the second source). Only
  # user-defined widgets are chainable as plain functions; builtin/completion
  # forms (rare for zle-line-init) are left unchained.
  if [[ "\${widgets[zle-line-init]:-}" == "user:__rox_prompt_mark" ]]; then
    :
  elif (( \${+widgets[zle-line-init]} )) && [[ "\${widgets[zle-line-init]}" == user:* ]]; then
    __rox_prev_line_init_fn="\${widgets[zle-line-init]#user:}"
  else
    __rox_prev_line_init_fn=""
  fi
  __rox_prompt_mark() {
    printf "${escapedMarker}"
    # Why: call the prior hook as a plain function, not an aliased widget, so
    # $WIDGET stays zle-line-init for add-zle-hook-widget dispatchers.
    if [[ -n "\${__rox_prev_line_init_fn:-}" ]]; then
      "\${__rox_prev_line_init_fn}" "$@"
    fi
  }
  zle -N zle-line-init __rox_prompt_mark
fi
`
}

export function getZshFinalZdotdirRestoreBlock(homeExpression = '"${ROX_ORIG_ZDOTDIR:-$HOME}"') {
  return `_rox_home=${homeExpression}
case "\${_rox_home%/}" in
  */shell-ready/zsh) _rox_home="$HOME" ;;
esac
# Why: after Rox's last wrapper file has loaded, the interactive shell should
# expose the same ZDOTDIR a normal zsh startup would expose.
export ZDOTDIR="$_rox_home"
unset _rox_home
`
}
