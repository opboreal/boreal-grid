#!/usr/bin/env bash
# Op BOREAL: check Docker before up.sh or down.sh does anything.
# Sourced by those scripts, not run on its own:
#   . ./docker-check.sh && boreal_docker_check
# Stops with a plain message when Docker, the Compose v2 plugin or the Docker
# service is missing. Some distributions ship Docker without Compose v2, and then
# "docker compose up -d" fails with "unknown shorthand flag: 'd' in -d".

# Which package adds Compose v2 here, from /etc/os-release and what installed Docker.
boreal_compose_hint() {
  local id="" like="" osr="${BOREAL_OS_RELEASE:-/etc/os-release}"   # override only for tests
  if [ -r "$osr" ]; then
    # shellcheck disable=SC1090
    id=$(. "$osr" && printf '%s' "${ID:-}")
    # shellcheck disable=SC1090
    like=$(. "$osr" && printf '%s' "${ID_LIKE:-}")
  fi
  case " $id $like " in
    *" debian "*|*" ubuntu "*)
      if command -v dpkg >/dev/null 2>&1 && dpkg -s docker-ce >/dev/null 2>&1; then
        echo "  Docker here comes from Docker's own repository. Install the plugin with:"
        echo "    sudo apt update && sudo apt install docker-compose-plugin"
        echo "  (Linux Mint: Docker's repository line must use the Ubuntu codename, e.g. noble, not Mint's.)"
      else
        echo "  Docker here comes from your system's packages. Install the plugin with:"
        echo "    sudo apt update && sudo apt install docker-compose-v2"
        echo "  If apt can't find it, Docker came from Docker's own repository:"
        echo "    sudo apt install docker-compose-plugin"
      fi ;;
    *" fedora "*|*" rhel "*|*" centos "*)
      echo "  Install the plugin with:"
      echo "    sudo dnf install docker-compose-plugin" ;;
    *" arch "*)
      echo "  Install it with:"
      echo "    sudo pacman -S docker-compose" ;;
    *)
      echo "  Ubuntu, Linux Mint, Debian (system Docker):  sudo apt install docker-compose-v2"
      echo "  Docker's own repository (any distribution):  install docker-compose-plugin"
      echo "  Fedora:                                       sudo dnf install docker-compose-plugin"
      echo "  Arch:                                         sudo pacman -S docker-compose" ;;
  esac
  echo "  More: https://docs.docker.com/compose/install/linux/"
}

boreal_docker_check() {
  if ! command -v docker >/dev/null 2>&1; then
    {
      echo "Stop: Docker is not installed."
      echo "  Op BOREAL needs Docker Engine with the Compose v2 plugin."
      echo "  Install steps: https://docs.docker.com/engine/install/ (Linux Mint and Pop!_OS: use the Ubuntu steps)"
    } >&2
    return 1
  fi

  if ! docker compose version >/dev/null 2>&1; then
    {
      echo "Stop: Docker is installed, but its Compose v2 plugin is not, so \"docker compose\" doesn't work here."
      boreal_compose_hint
      if command -v docker-compose >/dev/null 2>&1; then
        echo "  The older separate \"docker-compose\" command is installed, but Op BOREAL needs \"docker compose\" (the plugin)."
      fi
      echo "  Check it worked with:  docker compose version"
      echo "  Then run this again. Nothing was changed."
    } >&2
    return 1
  fi

  if ! docker info >/dev/null 2>&1; then
    {
      echo "Stop: Docker is installed, but this script can't reach the Docker service."
      if [ "$(id -u)" != 0 ]; then
        echo "  Run it with sudo (sudo $0), or add yourself to the docker group and sign in again."
      fi
      echo "  If it still fails, start Docker:  sudo systemctl enable --now docker"
      echo "  Then run this again. Nothing was changed."
    } >&2
    return 1
  fi
}
