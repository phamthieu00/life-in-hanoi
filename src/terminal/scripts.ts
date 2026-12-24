import type { Script } from './nvim/editor';
import { PROJECTS } from './nvim/projects';

/**
 * Kịch bản cho terminal. Mỗi phiên là một chuỗi lệnh kèm kết quả.
 * Dòng kết quả bắt đầu bằng "§r" đỏ, "§g" xanh lá, "§y" vàng, "§d" mờ, "§b" xanh dương, "§m" tím.
 */
export type Ctx = 'office' | 'home' | 'cafe';

export interface Step {
  cmd: string;
  out?: string[] | (() => string[]);
  /** Gõ lệnh này trước, ngập ngừng, xóa hết rồi mới gõ `cmd`. */
  oops?: string;
  /** Đổi thư mục hiện trên dấu nhắc. */
  cwd?: string;
  clear?: boolean;
  /** Giây chờ sau khi in xong kết quả. */
  wait?: number;
  /** Lệnh này mở neovim và làm theo kịch bản. */
  edit?: Script;
}
export type Session = Step[];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const int = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const id = (n: number) =>
  Array.from({ length: n }, () => 'abcdefghjkmnpqrstvwxz256789'[int(0, 26)]).join('');
const pad = (s: string | number, n: number) => String(s).padEnd(n);

function podTable(_ns: string, apps: string[], bad?: { app: string; status: string }): string[] {
  const rows = [`§d${pad('NAME', 34)}${pad('READY', 8)}${pad('STATUS', 20)}${pad('RESTARTS', 10)}AGE`];
  for (const app of apps) {
    const n = int(1, 3);
    for (let i = 0; i < n; i++) {
      const name = `${app}-${id(9)}-${id(5)}`;
      const broken = bad && bad.app === app && i === 0;
      const line = `${pad(name, 34)}${pad(broken ? '0/1' : '1/1', 8)}${pad(broken ? bad.status : 'Running', 20)}${pad(broken ? int(6, 40) : int(0, 2), 10)}${int(1, 40)}${'hdm'[int(0, 1)]}`;
      rows.push(broken ? `§r${line}` : line);
    }
  }
  return rows;
}

const PROD_APPS = ['api-gateway', 'auth-service', 'payment-service', 'notification', 'web-frontend', 'redis'];

const nodes = (names: string[], ver: string) => () => [
  `§d${pad('NAME', 16)}${pad('STATUS', 10)}${pad('ROLES', 16)}${pad('AGE', 8)}VERSION`,
  ...names.map((n, i) => `${pad(n, 16)}${pad('Ready', 10)}${pad(i === 0 ? 'control-plane' : 'worker', 16)}${pad(`${int(90, 400)}d`, 8)}${ver}`),
];

const top = () => [
  `§d${pad('NAME', 34)}${pad('CPU(cores)', 14)}MEMORY(bytes)`,
  ...PROD_APPS.slice(0, 5).map((a) => `${pad(`${a}-${id(9)}-${id(5)}`, 34)}${pad(`${int(3, 480)}m`, 14)}${int(60, 900)}Mi`),
];

const logs = (svc: string) => () =>
  Array.from({ length: 5 }, () => {
    const ms = int(2, 180);
    const path = ['/healthz', '/api/v1/orders', '/api/v1/users/me', '/metrics', '/api/v1/cart'][int(0, 4)];
    return `§d${new Date().toISOString().slice(11, 19)} [${svc}] GET ${path} 200 ${ms}ms`;
  });

const dockerBuild = (tag: string) => () => [
  '[+] Building 14.8s (12/12) FINISHED',
  '§d => [internal] load build definition from Dockerfile            0.0s',
  '§d => [1/6] FROM docker.io/library/node:22-alpine                 1.2s',
  '§d => [2/6] WORKDIR /app                                          0.1s',
  '§d => [3/6] COPY package.json pnpm-lock.yaml ./                   0.1s',
  '§d => [4/6] RUN pnpm install --frozen-lockfile                    8.7s',
  '§d => [5/6] COPY . .                                              0.3s',
  '§d => [6/6] RUN pnpm build                                        4.1s',
  ` => => naming to ${tag}`,
];

const OFFICE: Session[] = [
  [
    { cmd: 'kubectl get nodes', out: nodes(['master-01', 'worker-01', 'worker-02', 'worker-03'], 'v1.33.2') },
    { cmd: 'kubectl get pods -n prod', oops: 'kubectl get pod -n pord', out: () => podTable('prod', PROD_APPS) },
    { cmd: 'kubectl top pods -n prod', out: top },
    { cmd: 'kubectl logs -f deploy/api-gateway -n prod --tail=5', out: logs('api-gateway'), wait: 3 },
  ],
  [
    { cmd: 'cd ~/work/api && git pull --rebase', cwd: '~/work/api', out: ['§dremote: Enumerating objects: 23, done.', 'Updating 4f2a9c1..b81e07d', '§gFast-forward', ' 6 files changed, 84 insertions(+), 31 deletions(-)'] },
    { cmd: 'docker build -t registry.local/api:1.4.2 .', out: dockerBuild('registry.local/api:1.4.2'), wait: 1.5 },
    { cmd: 'docker push registry.local/api:1.4.2', out: ['The push refers to repository [registry.local/api]', '§d5f70bf18a086: Pushed', '§d8e2c1a7b9d44: Pushed', '§g1.4.2: digest: sha256:9b1c…e4d2 size: 1786'] },
    {
      cmd: 'helm upgrade --install api ./charts/api -n staging --set image.tag=1.4.2',
      oops: 'helm upgrade --install api ./charts/api -n prod',
      out: ['Release "api" has been upgraded. Happy Helming!', '§dNAME: api', '§dNAMESPACE: staging', '§gSTATUS: deployed', '§dREVISION: 42'],
    },
    { cmd: 'kubectl rollout status deploy/api -n staging', out: ['Waiting for deployment "api" rollout to finish: 1 of 3 updated replicas are available...', 'Waiting for deployment "api" rollout to finish: 2 of 3 updated replicas are available...', '§gdeployment "api" successfully rolled out'], wait: 2.5 },
  ],
  [
    { cmd: 'ssh worker-03', out: ['§dLast login: from 10.0.3.14', 'Welcome to Ubuntu 24.04.2 LTS (GNU/Linux 6.8.0-71-generic x86_64)'] },
    { cmd: 'df -h /', out: ['§dFilesystem      Size  Used Avail Use% Mounted on', '/dev/nvme0n1p2  196G  121G   66G  65% /'] },
    { cmd: 'free -h', out: ['§d               total        used        free      shared  buff/cache   available', 'Mem:            31Gi        18Gi       2.1Gi       412Mi        10Gi        12Gi', 'Swap:             0B          0B          0B'] },
    { cmd: 'uptime', out: () => [` ${new Date().toTimeString().slice(0, 8)} up 213 days,  4:12,  2 users,  load average: ${rnd(0.4, 2.8).toFixed(2)}, ${rnd(0.4, 2.2).toFixed(2)}, ${rnd(0.4, 1.9).toFixed(2)}`] },
    { cmd: 'journalctl -u kubelet --since "10 min ago" | tail -3', out: ['§dkubelet[1203]: I0101 "SyncLoop (PLEG): event for pod" pod="prod/api-gateway"', '§dkubelet[1203]: I0101 "Probe succeeded" probe="readiness" pod="prod/auth-service"', '§dkubelet[1203]: I0101 "SyncLoop (housekeeping)"'] },
    { cmd: 'exit', out: ['logout', '§dConnection to worker-03 closed.'] },
  ],
  [
    { cmd: 'cd ~/work/infra && terraform plan', cwd: '~/work/infra', out: ['§dRefreshing state... [id=vpc-0a1b2c3d]', '', '§g  + resource "aws_instance" "worker" {', '§g      + instance_type = "t3.large"', '§g    }', '§y  ~ resource "aws_security_group" "k8s" {', '', '§gPlan: 2 to add, 1 to change, 0 to destroy.'], wait: 3 },
    { cmd: 'git add -A && git commit -m "infra: thêm 2 worker cho cụm prod"', oops: 'git commit -m "fix"', out: ['[main 7c3e1f9] infra: thêm 2 worker cho cụm prod', ' 3 files changed, 41 insertions(+), 2 deletions(-)'] },
    { cmd: 'git push', oops: 'git push --force', out: ['§dEnumerating objects: 9, done.', 'To gitlab.local:devops/infra.git', '   b81e07d..7c3e1f9  main -> main'] },
  ],
  [
    { cmd: 'cd ~/work/infra && nvim deployment.yaml', cwd: '~/work/infra', edit: PROJECTS.yaml },
    { cmd: 'kubectl diff -f deployment.yaml', out: ['§r-  replicas: 2', '§g+  replicas: 3', '§r-          image: registry.local/payment:2.0.6', '§g+          image: registry.local/payment:2.0.7'] },
    { cmd: 'kubectl apply -f deployment.yaml', out: ['§gdeployment.apps/payment-service configured'] },
    { cmd: 'kubectl get hpa -n prod', out: ['§dNAME              REFERENCE                    TARGETS   MINPODS   MAXPODS   REPLICAS', 'api-gateway       Deployment/api-gateway       41%/70%   2         10        3', 'payment-service   Deployment/payment-service   58%/70%   2         8         3'] },
  ],
  [
    { cmd: 'kubectl get ns', oops: 'kubectl delete ns prod', out: ['§dNAME              STATUS   AGE', 'default           Active   412d', 'kube-system       Active   412d', 'monitoring        Active   398d', 'prod              Active   401d', 'staging           Active   401d'] },
    { cmd: 'kubectl get ingress -A', out: ['§dNAMESPACE   NAME      CLASS   HOSTS               ADDRESS       PORTS', 'prod        web       nginx   app.example.vn      10.0.0.240    80, 443', 'prod        api       nginx   api.example.vn      10.0.0.240    80, 443', 'monitoring  grafana   nginx   grafana.local       10.0.0.240    80, 443'] },
    { cmd: 'history | grep kubectl | wc -l', out: () => [String(int(4200, 9800))] },
    { cmd: 'clear', clear: true },
  ],
  [
    { cmd: 'docker ps --format "table {{.Names}}\\t{{.Status}}"', out: ['§dNAMES            STATUS', 'gitlab-runner    Up 6 days', 'registry         Up 3 weeks', 'prometheus       Up 3 weeks', 'grafana          Up 3 weeks (healthy)'] },
    { cmd: 'docker stats --no-stream', out: () => ['§dNAME            CPU %     MEM USAGE / LIMIT     NET I/O', `gitlab-runner   ${rnd(1, 80).toFixed(2)}%    ${int(200, 900)}MiB / 4GiB      1.2GB / 800MB`, `registry        ${rnd(0, 4).toFixed(2)}%     ${int(40, 120)}MiB / 1GiB       44GB / 91GB`, `prometheus      ${rnd(2, 20).toFixed(2)}%    ${int(600, 1900)}MiB / 4GiB     8.1GB / 2.3GB`] },
    { cmd: 'curl -s -o /dev/null -w "%{http_code} %{time_total}s\\n" https://api.example.vn/healthz', out: () => [`§g200 ${rnd(0.03, 0.4).toFixed(3)}s`] },
    { cmd: 'ping -c 3 10.0.0.1', out: () => ['PING 10.0.0.1 (10.0.0.1): 56 data bytes', ...[0, 1, 2].map((i) => `64 bytes from 10.0.0.1: icmp_seq=${i} ttl=64 time=${rnd(0.3, 2.4).toFixed(3)} ms`), '§d3 packets transmitted, 3 packets received, 0.0% packet loss'] },
  ],
  [
    { cmd: 'kubectl get cronjob -n prod', out: ['§dNAME             SCHEDULE      SUSPEND   ACTIVE   LAST SCHEDULE', 'db-backup        0 2 * * *     False     0        9h', 'report-daily     30 7 * * *    False     0        4h', 'cleanup-tmp      */30 * * * *  False     0        12m'] },
    { cmd: 'kubectl get events -n prod --sort-by=.lastTimestamp | tail -4', out: ['§d12m   Normal   SuccessfulCreate   job/cleanup-tmp-29431230   Created pod', '§d12m   Normal   Completed          job/cleanup-tmp-29431230   Job completed', '§d4m    Normal   ScalingReplicaSet  deployment/api-gateway     Scaled up to 3', '§d2m    Normal   Pulled             pod/api-gateway            Successfully pulled image'] },
    { cmd: 'echo "ổn cả, đi lấy cốc cà phê"', out: ['ổn cả, đi lấy cốc cà phê'], wait: 3 },
  ],
];

const HOME: Session[] = [
  [
    { cmd: 'kubectl get nodes', out: nodes(['pi-master', 'pi-node-1', 'pi-node-2'], 'v1.33.1+k3s1') },
    { cmd: 'kubectl get pods -A | grep -v Running', out: ['§dNAMESPACE   NAME   READY   STATUS   RESTARTS   AGE', '§gkhông có gì hỏng, hiếm thật'] },
    { cmd: 'cd ~/homelab && docker compose ps', cwd: '~/homelab', out: ['§dNAME         SERVICE     STATUS', 'pihole       pihole      Up 12 days (healthy)', 'jellyfin     jellyfin    Up 12 days', 'vaultwarden  vault       Up 12 days', 'uptime-kuma  kuma        Up 12 days (healthy)'] },
    { cmd: 'docker compose pull && docker compose up -d', out: ['§d[+] Pulling 4/4', '§g ✔ jellyfin Pulled', '§d[+] Running 4/4', '§g ✔ Container jellyfin  Started'], wait: 2 },
  ],
  [
    { cmd: 'ansible-playbook -i inventory/pi.ini upgrade.yml', cwd: '~/homelab', out: ['', 'PLAY [raspberry] ***************************************', '', 'TASK [apt upgrade] *************************************', '§ychanged: [pi-node-1]', '§ychanged: [pi-node-2]', '§gok: [pi-master]', '', 'PLAY RECAP *********************************************', '§gpi-master   : ok=3  changed=0  failed=0', '§ypi-node-1   : ok=3  changed=1  failed=0', '§ypi-node-2   : ok=3  changed=1  failed=0'], wait: 3 },
    { cmd: 'vcgencmd measure_temp', out: () => [`temp=${rnd(41, 58).toFixed(1)}'C`] },
    { cmd: 'kubectl apply -f manifests/blog.yaml', out: ['§gdeployment.apps/blog configured', '§dservice/blog unchanged', '§dingress.networking.k8s.io/blog unchanged'] },
  ],
  [
    { cmd: 'htop', out: () => ['§d  CPU[' + '|'.repeat(int(4, 30)).padEnd(32) + `${int(8, 70)}%]`, '§d  Mem[' + '|'.repeat(int(12, 28)).padEnd(32) + '9.8G/16G]', '§d  PID USER   CPU%  MEM%  Command', '  812 me     12.1   4.2  k3s server', ' 1440 me      3.4   8.8  firefox', ' 2291 me      1.9   2.1  nvim main.go'], wait: 3 },
    { cmd: 'sudo apt update && sudo apt upgrade -y', oops: 'sudo rm -rf /', out: ['§dHit:1 http://archive.ubuntu.com/ubuntu noble InRelease', 'Reading package lists... Done', '§g0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'] },
    { cmd: 'clear', clear: true },
  ],
  [
    { cmd: 'cd ~/code/dotfiles && git log --oneline | head -4', cwd: '~/code/dotfiles', out: ['§y2d91c0a nvim: đổi theme lần thứ 12', '§y81af3e2 zsh: thêm alias k=kubectl', '§y5c0b77e tmux: sửa phím tắt', '§y1a2b3c4 init'] },
    { cmd: 'alias k=kubectl && k get pods -n blog', out: () => podTable('blog', ['blog', 'postgres']) },
    { cmd: 'echo "mai làm tiếp, đi ngủ sớm (nói vậy thôi)"', out: ['mai làm tiếp, đi ngủ sớm (nói vậy thôi)'], wait: 3 },
  ],
];

const CAFE: Session[] = [
  [
    { cmd: 'cd ~/code/blog && git status', cwd: '~/code/blog', out: ['On branch viet-bai-moi', 'Changes not staged for commit:', '§r	modified:   content/posts/k8s-o-nha.md', '', '§dno changes added to commit'] },
    { cmd: 'nvim content/posts/k8s-o-nha.md', edit: PROJECTS.md },
    { cmd: 'pnpm dev', out: ['', '§g  VITE v8.4.5  ready in 312 ms', '', '  ➜  Local:   http://localhost:5173/', '§d  ➜  press h + enter to show help'], wait: 3 },
  ],
  [
    { cmd: 'kubectl config use-context homelab', out: ['Switched to context "homelab".'] },
    { cmd: 'kubectl get pods -n blog', out: () => podTable('blog', ['blog', 'postgres']) },
    { cmd: 'git add -A && git commit -m "bài mới: k8s ở nhà"', oops: 'git commit -m "wip"', out: ['[viet-bai-moi 9e1f2aa] bài mới: k8s ở nhà', ' 1 file changed, 96 insertions(+), 3 deletions(-)'] },
    { cmd: 'git push -u origin viet-bai-moi', out: ['§dremote: Create a pull request for viet-bai-moi', ' * [new branch]      viet-bai-moi -> viet-bai-moi'] },
  ],
  [
    { cmd: 'docker run --rm -it alpine sh -c "echo xin chào từ container"', out: ['§dUnable to find image alpine:latest locally', '§dlatest: Pulling from library/alpine', 'xin chào từ container'] },
    { cmd: 'curl -s wttr.in/Hanoi?format=3', out: ['Hanoi: ⛅ +24°C'] },
    { cmd: 'echo "thêm một cốc nâu đá nữa"', out: ['thêm một cốc nâu đá nữa'], wait: 4 },
  ],
];

export const SESSIONS: Record<Ctx, Session[]> = { office: OFFICE, home: HOME, cafe: CAFE };

/** Mở dự án bằng neovim, code xong thì chạy các lệnh còn lại. */
const code = (edit: Script, ...after: Step[]): Session => [{ cmd: `cd ${edit.cwd} && nvim .`, cwd: edit.cwd, edit }, ...after];

/** Các buổi code, chiếm hơn một nửa thời gian ngồi máy. */
export const CODING: Record<Ctx, Session[]> = {
  office: [
    code(
      PROJECTS.ts,
      { cmd: 'git add -A && git commit -m "feat: API đơn gần đây"', oops: 'git commit -m "update"', out: ['[feat/don-gan-day 5e7c2b1] feat: API đơn gần đây', ' 3 files changed, 27 insertions(+)', '§d create mode 100644 src/orders/orders.service.spec.ts'] },
      { cmd: 'git push -u origin feat/don-gan-day', out: ['§dremote: To create a merge request for feat/don-gan-day, visit the project page', ' * [new branch]      feat/don-gan-day -> feat/don-gan-day'] },
    ),
    code(
      PROJECTS.py,
      { cmd: 'python3 report.py access.log | head -2', out: ['18204 requests', '    41  /api/orders'] },
      { cmd: 'git add -A && git commit -m "report: đếm lỗi 5xx theo đường dẫn"', out: ['[main c04d9ae] report: đếm lỗi 5xx theo đường dẫn', ' 2 files changed, 24 insertions(+)'] },
    ),
  ],
  home: [
    code(
      PROJECTS.go,
      { cmd: 'go run ./cmd/server &', oops: 'go rnu ./cmd/server &', out: ['[1] 48213', '§dlistening on :8080'] },
      { cmd: 'curl -s localhost:8080/readyz', out: ['§g{"status":"ready"}'] },
      { cmd: 'git add -A && git commit -m "feat: thêm readyz" && git push', oops: 'git commit -am "asdf"', out: ['[main 2d91c0a] feat: thêm readyz', ' 3 files changed, 52 insertions(+)', '   81af3e2..2d91c0a  main -> main'] },
    ),
    code(PROJECTS.codex, { cmd: 'git commit -am "fix: khoá khi đọc cache"', out: ['[cache 7f20d3c] fix: khoá khi đọc cache', ' 1 file changed, 2 insertions(+)'] }),
    code(PROJECTS.exporter, { cmd: 'docker compose ps exporter', out: ['§dNAME                 SERVICE    STATUS', 'homelab-exporter-1   exporter   Up 2 minutes'] }),
  ],
  cafe: [code(PROJECTS.tsx, { cmd: 'pnpm dev', out: ['', '§g  VITE ready in 312 ms', '', '  ➜  Local:   http://localhost:5173/', '§d  ➜  press h + enter to show help'], wait: 3 })],
};

export const HOSTS: Record<Ctx, string> = { office: 'office', home: 'homelab', cafe: 'macbook' };

export interface Incident {
  /** Dòng cảnh báo đỏ hiện ra đầu tiên. */
  alert: string[];
  /** Câu than thở hiện trong bong bóng. */
  bubble: string;
  fix: Step[];
  done: string;
  restarts: number;
  fridayOnly?: boolean;
}

export const INCIDENTS: Incident[] = [
  {
    alert: ['[ALERT] payment-service: CrashLoopBackOff (prod)', '[ALERT] 5xx rate 38% trong 2 phút'],
    bubble: 'Thôi xong, payment sập!',
    fix: [
      { cmd: 'kubectl get pods -n prod | grep payment', out: () => podTable('prod', ['payment-service'], { app: 'payment-service', status: 'CrashLoopBackOff' }).slice(1) },
      { cmd: 'kubectl logs deploy/payment-service -n prod --tail=3', out: ['§rError: connect ECONNREFUSED redis:6379', '§r    at TCPConnectWrap.afterConnect [as oncomplete]', '§rnpm ERR! code ELIFECYCLE'] },
      { cmd: 'kubectl rollout restart deploy/redis -n prod', out: ['deployment.apps/redis restarted'] },
      { cmd: 'kubectl rollout status deploy/payment-service -n prod', out: ['Waiting for deployment "payment-service" rollout to finish...', '§gdeployment "payment-service" successfully rolled out'] },
    ],
    done: '[RESOLVED] payment-service: Running 3/3',
    restarts: 4,
  },
  {
    alert: ['[ALERT] api-gateway: OOMKilled (prod)', '[ALERT] container bị kill 7 lần trong 10 phút'],
    bubble: 'Lại OOMKilled...',
    fix: [
      { cmd: 'kubectl describe pod -n prod -l app=api-gateway | grep -A2 "Last State"', out: ['§r    Last State:     Terminated', '§r      Reason:       OOMKilled', '§r      Exit Code:    137'] },
      { cmd: 'kubectl set resources deploy/api-gateway -n prod --limits=memory=1Gi', oops: 'kubectl set resources deploy/api-gateway -n prod --limits=memory=1Mi', out: ['deployment.apps/api-gateway resource requirements updated'] },
      { cmd: 'kubectl get pods -n prod -l app=api-gateway', out: () => podTable('prod', ['api-gateway']) },
    ],
    done: '[RESOLVED] api-gateway: bộ nhớ ổn định',
    restarts: 7,
  },
  {
    alert: ['[ALERT] web-frontend: ImagePullBackOff (prod)'],
    bubble: 'Ai gõ nhầm tag thế này?',
    fix: [
      { cmd: 'kubectl describe pod -n prod -l app=web-frontend | tail -2', out: ['§r  Failed to pull image "registry.local/web:lastest": not found', '§r  Back-off pulling image "registry.local/web:lastest"'] },
      { cmd: 'kubectl set image deploy/web-frontend web=registry.local/web:latest -n prod', out: ['deployment.apps/web-frontend image updated'] },
      { cmd: 'kubectl rollout status deploy/web-frontend -n prod', out: ['§gdeployment "web-frontend" successfully rolled out'] },
    ],
    done: '[RESOLVED] web-frontend: "lastest" → "latest"',
    restarts: 2,
  },
  {
    alert: ['[ALERT] worker-02: disk usage 100%', '[ALERT] kubelet: eviction threshold met'],
    bubble: 'Đầy ổ cứng rồi!',
    fix: [
      { cmd: 'ssh worker-02 df -h /', out: ['§dFilesystem      Size  Used Avail Use% Mounted on', '§r/dev/nvme0n1p2  196G  196G     0 100% /'] },
      { cmd: 'ssh worker-02 docker system prune -af', out: ['§dDeleted Images: 214', '§gTotal reclaimed space: 87.4GB'] },
      { cmd: 'ssh worker-02 df -h /', out: ['§dFilesystem      Size  Used Avail Use% Mounted on', '§g/dev/nvme0n1p2  196G  109G   87G  56% /'] },
    ],
    done: '[RESOLVED] worker-02: disk 56%',
    restarts: 0,
  },
  {
    alert: ['[ALERT] api.example.vn: SSL certificate expired'],
    bubble: 'Quên gia hạn chứng chỉ...',
    fix: [
      { cmd: 'kubectl get certificate -n prod', out: ['§dNAME      READY   SECRET    AGE', '§rapi-tls   False   api-tls   90d'] },
      { cmd: 'kubectl delete certificaterequest -n prod --all && cmctl renew api-tls -n prod', out: ['certificaterequest.cert-manager.io "api-tls-1" deleted', '§gManually triggered issuance of Certificate prod/api-tls'] },
      { cmd: 'kubectl get certificate -n prod', out: ['§dNAME      READY   SECRET    AGE', '§gapi-tls   True    api-tls   90d'] },
    ],
    done: '[RESOLVED] chứng chỉ mới, hạn 90 ngày',
    restarts: 0,
  },
  {
    alert: ['[ALERT] không phân giải được auth-service.prod.svc', '[ALERT] coredns: 2/2 pods not ready'],
    bubble: 'Lúc nào cũng là DNS.',
    fix: [
      { cmd: 'kubectl get pods -n kube-system -l k8s-app=kube-dns', out: () => podTable('kube-system', ['coredns'], { app: 'coredns', status: 'CrashLoopBackOff' }) },
      { cmd: 'kubectl rollout restart deploy/coredns -n kube-system', out: ['deployment.apps/coredns restarted'] },
      { cmd: 'kubectl run -it --rm dns --image=busybox -- nslookup auth-service.prod', out: ['§gName:      auth-service.prod.svc.cluster.local', '§gAddress:   10.43.118.7'] },
    ],
    done: "[RESOLVED] it's always DNS",
    restarts: 2,
  },
  {
    alert: ['[ALERT] prod: error rate 61% sau bản deploy 16:42 thứ Sáu', '[ALERT] ai deploy chiều thứ Sáu vậy?!'],
    bubble: 'Deploy chiều thứ Sáu... tại sao?!',
    fix: [
      { cmd: 'helm history api -n prod | tail -2', out: ['§d41  deployed    api-1.4.1  Upgrade complete', '§r42  failed      api-1.4.2  Upgrade "api" failed'] },
      { cmd: 'helm rollback api 41 -n prod', out: ['§gRollback was a success! Happy Helming!'] },
      { cmd: 'kubectl rollout status deploy/api -n prod', out: ['§gdeployment "api" successfully rolled out'] },
    ],
    done: '[RESOLVED] rollback về 1.4.1. Thứ Hai tính tiếp.',
    restarts: 3,
    fridayOnly: true,
  },
];
