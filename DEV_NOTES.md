### Dev workflows
#### Dependencies
The monorepo installs with [Bun](https://bun.sh) (`bun.lock`); the packages and apps still run on Node.
`bunfig.toml` only lets `bun add`, `bun update` and resolving installs take versions published at least
3 days ago; Richard's own packages are exempt by exact name in its `minimumReleaseAgeExcludes`. CI and the
Dockerfile install with `bun install --frozen-lockfile`.

#### Setup
```
bun install
bun run playwright install
docker compose up -d
echo 'POSTGRES=postgres://postgres:postgres@127.0.0.1:6543/dev\nAPI_KEY=secret_key\nPORT=3333' > tests/test-worker/.env
bun run --filter test-worker seed

brew install pstree
```

#### Develop UI
```
echo 'ENSCHEDULE_WORKER_URL=http://localhost:3333\nAPI_KEY=secret_key' > apps/dashboard/.env

bun run dev
SKIP_SETUP=true DASHBOARD_URL=http://localhost:3000 ENSCHEDULE_WORKER_URL=http://localhost:3333 bun run playwright test --ui
```

#### Run all tests in parallel
```
bun run --filter @enschedule/dashboard build
bun run playwright test
```

##### To kill any lingering processes, run:
```bash
# Get $PID by pstree | grep 'enschedule/node_modules/.bun/turbo'
kill -- -$(ps -o pgid= $PID | grep -o '[0-9]*')
```

# Hub to work with package.json
* pg-driver
* types
* worker-api
* worker must have main field that points to "./dist/index.js"


# Publishing npm packages
```bash
bun run build
node ./release-package.js # during dev some packages have their main field point to ts files to aid when jumping to definition in vscode. When publishing to npm it is important that these fields change to pointing at the files in the dist folders. Done using release-package.js script. It also replaces the workspace: specs with the packages' versions, since changeset publish publishes with npm, which keeps them as they are
bun run changeset # create the new changelog
gst | grep modified | grep package.json | awk '{ print $2  }' | xargs git checkout --
bun run changeset version # update the package.json files
git add .
git commit -m "new major version for npm packages to integrate authorization and authentication with api keys and sessions"
git push
```

if a version is bumped it will be published in the pipeline


# Testing before pushing
```bash
bun run lint
bun run typecheck
bun run --filter=@enschedule/types --filter=@enschedule/cli test
TEST_DIALECT=pg bun run --filter=@enschedule/pg-driver test
TEST_DIALECT=sqlite bun run --filter=@enschedule/pg-driver test
```

As a one liner:
```bash
bun run lint && \
bun run typecheck && \
bun run --filter=@enschedule/types --filter=@enschedule/cli test && \
TEST_DIALECT=sqlite bun run --filter=@enschedule/pg-driver test
```

## Playwright tests
```
docker compose up -d
bun run playwright install
bun run --filter test-worker seed
bun run --filter @enschedule/dashboard build

bun run dev
SKIP_SETUP=true DASHBOARD_URL=http://localhost:3000 ENSCHEDULE_WORKER_URL=http://localhost:3333 bun run playwright test --ui
```

## Build images to test container locally
```
./infrastructure/build-images.sh
docker container run -itd --rm \
  --name enschedule-dashboard \
  -e SQLITE=":memory:" \
  -e IMPORT_FUNCTIONS="@enschedule-fns/fetch,@enschedule-fns/log" \
  -e ENSCHEDULE_ACCESS_TOKEN_SECRET=secret_key \
  -e ENSCHEDULE_REFRESH_TOKEN_SECRET=secret_key \
  -e ENSCHEDULE_COOKIE_SESSION_SECRET=s3cr3t \
  -e ADMIN_ACCOUNT=adm1n:s3cr3t \
  -p 3333:3000 \
  ghcr.io/ricsam/enschedule-dashboard:alpha
```

## Utils
```
TEST_UTILS=true SKIP_SETUP=true DASHBOARD_URL=http://localhost:3000 ENSCHEDULE_WORKER_URL=http://localhost:3333 bun run playwright test --grep create_many_runs
```

## Debug playwright in the UI
```bash
bun run playwright show-report "$HOME/Downloads/playwright-report (1)"
```
