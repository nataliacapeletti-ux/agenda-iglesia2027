-- Estructura de la base de datos (MySQL / MariaDB).
-- No hace falta ejecutarlo a mano: instalar.php lo corre por vos.

-- Personas que pueden entrar: administración o líderes de ministerio.
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','leader') NOT NULL DEFAULT 'leader',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ministerios de la iglesia (Jóvenes, Alabanza, etc.).
CREATE TABLE IF NOT EXISTS ministries (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(80)  NOT NULL UNIQUE,
  description VARCHAR(500) NOT NULL DEFAULT '',
  color       CHAR(7)      NOT NULL DEFAULT '#1d4ed8',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Encargados: qué usuario está a cargo de qué ministerio (puede haber varios de cada lado).
CREATE TABLE IF NOT EXISTS ministry_leaders (
  ministry_id INT NOT NULL,
  user_id     INT NOT NULL,
  PRIMARY KEY (ministry_id, user_id),
  FOREIGN KEY (ministry_id) REFERENCES ministries(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)     REFERENCES users(id)      ON DELETE CASCADE
) ENGINE=InnoDB;

-- Eventos de la agenda. Las fechas se guardan en la hora local de la iglesia.
CREATE TABLE IF NOT EXISTS events (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  ministry_id INT NOT NULL,
  title       VARCHAR(120)  NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  location    VARCHAR(160)  NOT NULL DEFAULT '',
  start_at    DATETIME NOT NULL,
  end_at      DATETIME NULL,
  created_by  INT NULL,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_events_start (start_at),
  FOREIGN KEY (ministry_id) REFERENCES ministries(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by)  REFERENCES users(id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesiones abiertas: cada vez que alguien entra se crea un "token" que guarda su navegador.
CREATE TABLE IF NOT EXISTS sessions (
  token      CHAR(64) PRIMARY KEY,
  user_id    INT NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Intentos de entrada fallidos, para frenar a quien prueba contraseñas al azar.
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key VARCHAR(120) PRIMARY KEY,
  failures    INT NOT NULL DEFAULT 0,
  reset_at    DATETIME NOT NULL
) ENGINE=InnoDB;
