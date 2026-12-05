
# DreamPlanner — Azure Infrastructure

Terraform configuration for the DreamPlanner network, PostgreSQL and database access in Microsoft Azure.

## Architecture

The infrastructure uses a three-tier network architecture in the Azure Poland Central region.

| Component | Name | Address space |
|---|---|---|
| Resource Group | rg-dreamplanner-dev | — |
| Virtual Network | dreamplanner-vnet | 10.13.0.0/16 |
| Frontend Subnet | snet-frontend | 10.13.1.0/24 |
| Backend Subnet | snet-backend | 10.13.2.0/24 |
| Database Subnet | snet-database | 10.13.3.0/24 |

The database subnet hosts the PostgreSQL Private Endpoint. It is not delegated to the PostgreSQL service.
App Service is managed hosting, not a VM inside these subnets. The frontend is
public and has no VNet integration; browsers call the public HTTPS API directly.
The backend and migration App Service use the backend subnet for outbound SQL.
Its NSG does not restrict the public App Service HTTPS ingress. See the final
[architecture diagram](../README.md#technologie-i-architektura).

## Network Security

Three Network Security Groups are associated with the subnets:

- nsg-frontend — allows inbound HTTPS traffic on TCP 443.
- nsg-backend — allows inbound TCP 8000 from the frontend subnet and denies other inbound VNet traffic.
- nsg-database — allows inbound TCP 5432 from the backend subnet and denies other inbound VNet traffic.

Additional default Azure NSG rules apply.

The PostgreSQL endpoint accepts private connections from the backend subnet. A backend host must be connected to this VNet to use the private route; deploying an application somewhere in Azure alone is insufficient.

## Terraform Structure

| File | Purpose |
|---|---|
| main.tf | Azure provider and Virtual Network |
| variables.tf | Configurable infrastructure values |
| subnets.tf | Three Azure subnets |
| nsg.tf | Network Security Groups, rules and associations |
| outputs.tf | Infrastructure resource identifiers |
| database.tf | PostgreSQL, Private Endpoint, DNS, Key Vault and backend identity |
| team.tf | Team visibility, database secret access and identity assignment |
| backend-access.tf | Existing backend references and system-identity runtime/CI roles |
| private-migrations.tf | Dedicated migration App Service, VNet integration and secret access |
| monitoring.tf | Logs, telemetry, budget and monitoring workbook |
| backend.hcl | Remote state backend configuration |
| .terraform.lock.hcl | Locked provider dependencies |

## Remote State

Terraform state is stored in Azure Blob Storage.

- Resource Group: rg-dreamplanner-dev
- Storage Account: st19398dreamplanner7439
- Container: tfstate
- Blob key: dreamplanner-dev.tfstate

The backend uses Microsoft Entra ID authentication through Azure CLI.

The Terraform state must not be committed to Git.

## Deployment

### Backend CI and migrations

`backend-access.tf` records backend deployment and runtime role assignments.
`private-migrations.tf` adds a migration App Service stopped between runs on the
existing backend plan and VNet integration subnet. Its identity receives only
ACR pull and access to `database-url-migration`; GitHub controls the job through
HTTPS. See [private migrations](../database/private-migrations.md).

Roll out and verify the private migration service and updated workflow before
applying the database network restriction. The old public-runner workflow cannot
migrate after public access is disabled. Review the entire Terraform plan:
legacy configuration still declares a deleted backend user-assigned identity.
Do not recreate unrelated resources during this network change.

Prerequisites:

- Azure CLI
- Terraform
- An authenticated Azure account
- Appropriate Azure RBAC permissions
- Storage Blob Data Contributor access to the state container
- Key Vault Secrets Officer access for the identity running Terraform after the vault exists
- Three distinct SQL passwords supplied as the sensitive `database_passwords` variable

The DBA's state-container access is a bootstrap role assignment outside this Terraform state.
It is scoped to the `tfstate` container, not the entire subscription. Azure `Owner` alone
does not grant blob data access.

Supply `database_passwords` with keys `admin`, `migration`, and `app` through
`TF_VAR_database_passwords` or an ignored `database.auto.tfvars`. Use three separately
generated passwords, each at least 24 characters long. Never commit this file.
Terraform state and saved plans contain secret values; only trusted infrastructure
administrators should have access to the state container. Connection strings are
stored in Key Vault and are not emitted as Terraform outputs.

Run:

```bash
az login
export ARM_SUBSCRIPTION_ID=$(az account show --query id -o tsv)
export ARM_USE_AZUREAD=true
export ARM_USE_CLI=true

cd terraform

terraform init -backend-config=backend.hcl
terraform fmt -check
terraform validate
terraform plan
terraform apply
```

Review the Terraform plan before applying any changes.

The database is PostgreSQL 16 on `B_Standard_B1ms` with 32 GiB storage, seven-day
local backup retention and no HA or geo-redundant backup. This is a development
configuration. Compute, storage, Private Endpoint and Key Vault may consume Azure
credits; a student subscription does not by itself guarantee zero cost.

The target configuration disables public database access and removes `allow-dba`.
Do not add the Azure-wide `0.0.0.0` exception. Backend traffic uses the Private Endpoint and the
`privatelink.postgres.database.azure.com` DNS zone linked to the project VNet.
Always use the server FQDN, not the endpoint IP, so TLS hostname verification works.

The server and database have `prevent_destroy` protection. Review intentional
replacement or removal explicitly rather than bypassing the lifecycle guard.

## SQL initialization

Terraform creates the server and database, while `database/bootstrap.py` creates
SQL logins and grants. Key Vault secrets alone do not create SQL users.
Run from an authorized host with private VNet connectivity, with Azure CLI authenticated as the DBA:

```bash
python3 -m venv .venv
.venv/bin/pip install -r database/requirements.txt
.venv/bin/python database/bootstrap.py --vault-name kv-dreamplanner-77076
.venv/bin/python database/check_connection.py --vault-name kv-dreamplanner-77076
```

Both scripts read secrets into memory and do not print passwords. The check creates
a uniquely named disposable table as the migration login, verifies runtime CRUD,
checks TLS and denies runtime DDL, then removes the table. Run the same check from
the backend network to verify the private route. A laptop without private network
connectivity cannot run these checks after the public endpoint is disabled.

When rotating migration or application passwords, update the sensitive Terraform
input and Key Vault through Terraform, then rerun the bootstrap during a maintenance
window to synchronize the SQL logins. Terraform alone only rotates the administrator
login on the PostgreSQL server.

Application tables are deployed by the backend's Alembic migrations using
`dreamplanner_migrator`; `schema.sql` remains the reference model. Do not apply
both the reference SQL and an initial Alembic migration to the same database.

## Team access and current runtime identities

| Principal | Current role in the deployment |
| --- | --- |
| DBA | Database administration, bootstrap and reviewed Terraform operations; no secrets in Git |
| Backend developer | Existing project deployment grants and named database-secret access; see team.tf |
| Frontend developer | Frontend App Service and ACR grants; no database secret or SQL login |
| Backend system-assigned identity | AcrPull; Key Vault Secrets User at vault scope in backend-access.tf; DATABASE_URL references database-url-app |
| Migration App Service system-assigned identity | AcrPull; Key Vault Secrets User only on database-url-migration |
| id-dreamplanner-backend-github | OIDC on main, image push and deployment to backend/migration apps; does not need to read SQL secrets |

These are different from the application's admin, manager and employee roles.
Guest invitations and object IDs belong to the project tenant
`d6e86b7e-9310-46e8-9e3c-b44f06df413f`. IAM definitions and actual Azure role
assignments must be reconciled before a full apply.

The deleted user-assigned identity `id-dreamplanner-backend` is a **legacy
declaration** still present in database.tf, team.tf and outputs.tf. It is not the
current runtime identity and must not be attached as part of the current runbook.
Do not treat its legacy outputs as the active App Service configuration.
This documentation update does not alter Terraform resources or apply a plan.

The backend host must:

1. Integrate with snet-backend and resolve the PostgreSQL FQDN through private DNS.
2. Use its system-assigned identity for ACR authentication and Key Vault references.
3. Resolve database-url-app into server-side DATABASE_URL; ordinary requests use
   dreamplanner_app without DDL rights.
4. Leave schema changes to the dedicated migration app and dreamplanner_migrator.
5. Use TLS verify-full with the Linux CA bundle /etc/ssl/certs/ca-certificates.crt.

Do not use the endpoint IP in the connection URI or disable hostname verification.
The backend runtime's current vault-scoped grant is broader than a single-secret
grant; the migration app's grant is secret-scoped. See the
[DBA runbook](../database/README.md) for the distinction.

Frontend hosting remains in frontend.tf. Existing backend hosting is read as a
data source; the migration host is managed in private-migrations.tf. The shared
plan and registry are existing resources, not recreated by this configuration.

## Verification

After deployment:

```bash
terraform plan
terraform state list
```

A successful deployment should result in no unexpected infrastructure changes.

## Operating documentation

- [DBA runbook](../database/README.md)
- [Private database network](../database/network-requirements.md)
- [Private migrations](../database/private-migrations.md)
- [Database CI and HTTP persistence](../database/ci.md)
- [Monitoring and costs](../docs/monitoring.md)
- [Release procedure](../docs/release.md)
