# Agendamentos Faxina

API Java 21 com Spring Boot para gerenciamento de clientes, diaristas, servicos e agendamentos.

## Stack

- Java 21
- Spring Boot
- Spring Web
- Spring Data JPA
- Spring Security
- PostgreSQL
- JWT
- Flyway

## Configuracao

Crie um banco PostgreSQL chamado `agendamentos_faxina` ou ajuste as variaveis:

```bash
DB_URL=jdbc:postgresql://localhost:5432/agendamentos_faxina
DB_USERNAME=postgres
DB_PASSWORD=<senha-do-banco>
JWT_SECRET=<segredo-aleatorio-com-pelo-menos-32-caracteres>
APP_ADMIN_EMAIL=<email-do-administrador>
APP_ADMIN_PASSWORD=<senha-forte>
APP_CUSTOMER_DEFAULT_PASSWORD=<senha-inicial-dos-clientes>
```

As senhas, o segredo JWT e o email do administrador nao tem valor padrao: sem eles a aplicacao nao inicia.

A cada inicializacao, a aplicacao cria ou atualiza o usuario ADMIN com `APP_ADMIN_EMAIL` e `APP_ADMIN_PASSWORD`.

## Executar

```bash
mvn spring-boot:run
```

Depois acesse:

```text
http://localhost:8080
```

## Autenticacao

Login:

```http
POST /auth/login
Content-Type: application/json

{
  "login": "<email-do-administrador>",
  "senha": "<senha>"
}
```

Use o token retornado nos endpoints protegidos:

```http
Authorization: Bearer <token>
```

Cadastros publicos:

- `POST /auth/register/cliente`
- `POST /auth/register/diarista`

## Endpoints

Clientes:

- `GET /api/clientes` ADMIN
- `GET /api/clientes/{id}` ADMIN
- `GET /api/clientes/me` CLIENTE
- `POST /api/clientes` ADMIN
- `PUT /api/clientes/{id}` ADMIN
- `DELETE /api/clientes/{id}` ADMIN

Diaristas:

- `GET /api/diaristas` ADMIN, CLIENTE
- `GET /api/diaristas/{id}` ADMIN, CLIENTE
- `POST /api/diaristas` ADMIN
- `PUT /api/diaristas/{id}` ADMIN
- `DELETE /api/diaristas/{id}` ADMIN

Servicos:

- `GET /api/servicos` autenticado
- `GET /api/servicos/{id}` autenticado
- `POST /api/servicos` ADMIN
- `PUT /api/servicos/{id}` ADMIN
- `DELETE /api/servicos/{id}` ADMIN

Agendamentos:

- `GET /api/agendamentos` ADMIN ve todos, CLIENTE ve os seus, DIARISTA ve os atribuidos
- `GET /api/agendamentos/{id}` respeita o mesmo escopo
- `POST /api/agendamentos` ADMIN, CLIENTE
- `PUT /api/agendamentos/{id}` ADMIN, CLIENTE
- `PATCH /api/agendamentos/{id}/status` ADMIN, DIARISTA
- `DELETE /api/agendamentos/{id}` ADMIN, CLIENTE

## Observacao de build local

Se o Maven falhar com `PKIX path building failed` ao baixar dependencias, o problema esta no certificado/truststore Java local usado para acessar o Maven Central. Corrija o certificado da JDK ou configure um mirror Maven confiavel.
