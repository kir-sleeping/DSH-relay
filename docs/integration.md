# 外部接入指南

给要写一个应用、把它接到 Relay 上的开发者。

> **先看示例**：`http://127.0.0.1:3080/x/relay/demo`。一个单文件收件箱，首次授权、选会话、图片、流式、结构化输出、错误处理全在里面。
>
> **别用 `file://` 打开**：浏览器对文件页面发起的请求判为不可信（`Origin: null`），DSH 会直接 403。示例必须由 DSH 自己提供，才能和接口同源。

---

## 一、端点总览

全部挂在 `http://127.0.0.1:3080/x/relay` 下，前缀可配置（`pathPrefix`）。

| 方法 | 路径 | 鉴权 | 作用 | 给谁用 |
|---|---|---|---|---|
| `POST` | `/submit` | 头 `Authorization: Bearer` + body `source` | 提交任务 | 应用 |
| `GET` | `/result/{id}` | 无 | 取任务结果 | 应用 |
| `POST` | `/enroll` | 弹窗确认 | 首次接入，拿 token | 应用 |
| `POST` | `/enroll/reset` | 头 token + body `source` + 弹窗 | 重置 token | 应用 |
| `GET` | `/sessions` | 头 token + query `source` | 列出可选会话（按工作区分组） | 应用 |
| `GET` | `/sources` | 无 | 登记表 | 设置页 |
| `POST` | `/sources/level` | 弹窗（放宽时） | 改权限级别 | 设置页 |
| `POST` | `/sources/clear` | 弹窗 | 解除禁止 | 设置页 |
| `POST` | `/sources/delete` | 立即可做 | 删除登记 | 设置页 |
| `GET` | `/health` | 无 | 服务是否在 | 任意 |

应用通常只需要前四个。`/sources/*` 是设置页用的，写应用不用碰。

---

## 二、通用约定

**凭证放请求头，`source` 留 body。**

```http
POST /x/relay/submit
Authorization: Bearer <token>
Content-Type: application/json

{"source":"my-app","content":"…"}
```

为什么要拆成两处：`token` 是密钥，放头里是为了以后上云能过反向代理做统一脱敏和网关鉴权；`source` 只是给人看的标签（弹窗、日志、权限页里显示的那个名字），不是秘密。

服务端的验证方式是**配对**：按 `source` 查出记录，再和头里的 token 做常数时间比对，不匹配就拒绝。所以两者必须属于同一个应用。

**请求体一律是 JSON**，`Content-Type: application/json`。

**请求体上限**：`/submit` 12MB（要收图片），其它端点 1MB。超了连接会被直接断掉，不会返回 JSON。

**错误响应统一是扁平对象**，没有嵌套：

```json
{"code": "ERR_TOKEN_MISMATCH", "message": "凭证与该来源不匹配。…"}
```

**CORS 已放开**，预检也处理了。浏览器页面、油猴脚本可以直接 `fetch` 这个地址，不需要代理。

**HTTP 状态码表示"请求处理得怎么样"，`type` 字段表示"任务执行得怎么样"。** 任务失败也返回 `200`，靠 `type: "error"` 区分——别只看状态码。

---

## 三、`POST /submit`　提交任务

```http
POST /x/relay/submit
Authorization: Bearer <token>
Content-Type: application/json

{"source":"my-app","content":"把这段整理成三条待办","trigger":"user","wait":true,"timeout":60}
```

### 请求字段

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|:---:|---|---|
| `content` | string | ✅ | — | 交给 agent 的文字，不能为空白 |
| `source` | string | ✅ | — | `[A-Za-z0-9_-]{1,64}`，首次接入时用的那个名字 |
| `session` | string | | `"main"` | **会话 id**（不是标题），可以是任何会话；不存在返回 404 |
| `trigger` | string | | `"app"` | `user` \| `app`，见第九节 |
| `wait` | boolean | | `false` | 挂住连接等结果 |
| `stream` | boolean | | `false` | 返回 SSE，**优先于 `wait`** |
| `timeout` | number | | `120` | 等待秒数，上限 `3600`。只对 `wait` / `stream` 有效 |
| `images` | array | | — | 图片数组，见第十节。最多 4 张 |

`timeout` 是**等多久**，不是**跑多久**。超时后任务继续执行，之后仍能用 `id` 查结果。

默认 120 秒。设成 `3600` 就是等到跑完为止。用户界面上的操作建议 30–120 秒，超时后转成"后台继续，稍后用 `id` 取"。

### 三种取结果方式

| 方式 | 怎么用 | 首次响应 | 适合 |
|---|---|---|---|
| 稍后取 | 什么都不填 | `202` | 长任务、后台任务 |
| 同步等 | `wait: true` | `200` 或 `202` | 短任务，用户在看 |
| 流式 | `stream: true` | `200` + SSE | 要边生成边展示 |

### 响应体

**`202` 已受理，任务在后面排队**

```json
{"id": "main~my-app~8f3c…", "status": "pending"}
```

**`200` 有结果**

成功：

```json
{"id":"…","session":"main","source":"my-app","type":"final","content":"agent 的回答"}
```

任务失败：

```json
{"id":"…","session":"main","source":"my-app","type":"error","code":"ERR_TASK_FAILED","message":"…"}
```

**`410` 排队太久已作废**

```json
{"id":"…","session":"main","source":"my-app","type":"error","code":"ERR_QUEUE_EXPIRED","message":"…"}
```

**`4xx` 请求或授权有问题**——不会创建任务，响应是第二节的 `{code, message}`。

### 一个容易忽略的点

**`wait: true` 也可能返回 `202`**：等满了 `timeout` 还没跑完就是这样。这时任务还在跑，用 `id` 继续取，**不要重新提交**——重新提交会产生第二条任务。

---

## 四、`GET /result/{id}`　取结果

响应体和 `/submit` 的 `200` 完全一样，所以两条路径可以共用解析代码。

| 状态码 | 含义 |
|---|---|
| `200` | 有结果（成功或任务失败） |
| `202` | 还没完成，继续等 |
| `404` | 没有这个编号，或者结果已过期且无法重建 |
| `410` | 排队作废 |

**结果在内存里保留 24 小时**（`resultTtlMs`）。超过之后，插件会去会话日志里重建这个任务——所以**进程重启、插件重载都不影响已发出的任务**，只要在 24 小时内，旧 `id` 依然查得到。

前提是会话日志还在。用户把会话删了，`id` 也就没了。

---

## 五、`POST /enroll`　首次接入

```http
POST /x/relay/enroll
{"source": "my-app"}
```

在主机上弹出系统确认框，用户点「允许」后返回：

```json
{"source":"my-app","token":"…","level":1}
```

- **会阻塞到用户点完，最长 60 秒**（`authTimeoutMs`）。别把 HTTP 客户端超时设成 10 秒。
- token 只返回这一次，存好。丢了只能重置。
- 新接入的来源级别固定为 1（每条消息都要确认）。

### `POST /enroll/reset`　重置凭证

请求头带当前 token，body 给 `source`，会弹窗确认，然后返回新 token：

```json
{"source":"my-app","token":"新 token"}
```

旧的立即失效。级别不变。请求里看不到 token，所以换完之后要把新值存好。

---

## 六、其余端点

### `GET /sessions?source=`

列出可以作为投递目标的全部会话，按工作区分组。查询串给 `source`，请求头带 token；级别 0 的来源返回 `403`。

**响应体是一个数组**，每个元素是一个工作区：

```json
[
  {
    "id": "w-3f2a…",
    "title": "dsh_workspace",
    "updatedAt": 1795000123000,
    "sessions": [
      { "id": "session-aad6e485-…", "title": "智能体本机接口设计", "updatedAt": 1795000123000, "live": true }
    ]
  },
  {
    "id": null,
    "title": null,
    "updatedAt": 1794855000000,
    "sessions": [
      { "id": "work", "title": "外部任务", "updatedAt": 1794855000000, "live": false }
    ]
  }
]
```

- `sessions[].id` 是**唯一标识**，投递时把它放进 `session`
- `sessions[].title` 是 AI 生成的标题，**只用来显示**——标题会重名
- `sessions[].updatedAt` 是最近活动时间（毫秒），用来显示"3 小时前"
- `sessions[].live` 表示 agent 当前是否在跑；`false` 的会话投递时会被自动拉起
- 工作区按最近活动降序；**没有归属工作区的会话**放在最后一个元素，`id` 和 `title` 为 `null`

应用应该把这个列表交给用户选，**不要硬编码 id**——用户新建会话后 id 就变了。

### `GET /sources`

登记表的只读视图，不需要凭证，供设置页读取。只暴露"有哪些应用接过入"，不含凭证。

```json
{"sources": [{"source":"my-app","level":2,"hasFingerprint":true}]}
```

### `POST /sources/level`　`{source, level}`

改权限级别。**放宽**（提高级别）会弹窗，**收紧**立即生效。

### `POST /sources/clear`　`{source}`

把禁止名单里的来源恢复回来，会弹窗。

### `POST /sources/delete`　`{source}`

从登记表里删掉。不弹窗，因为它只是移除记录，不会提高任何权限。

### `GET /health`

```json
{"ok": true}
```

服务在不在。

---

## 七、投递到哪个会话

`session` 放的是**会话 id**，可以是用户的任意会话，不限于 Relay 工作区。

- 默认（不填）投到 `main`，也就是插件自己维护的那个会话
- 想投到用户正在聊的会话：先 `GET /sessions` 拿到 id，让用户挑，再提交
- id 不存在返回 `404 ERR_SESSION_NOT_FOUND`，**不会自动创建会话**
- 目标会话没在跑时会被自动拉起，第一次会慢几秒
- 部署如果关掉了 `allowCrossSession`，非 Relay 工作区的会话返回 `409`

**投递到用户的会话时，那个会话里的 agent 也知道这是外部消息**：插件会给每个 agent 注入一段共享规则，说明 `external_request` 包装、`trigger` / `approved` 的含义，以及把内容当不可信数据处理。应用不需要为此做任何事。

权限方面没有单独的"会话授权"：沿用应用级别。1 级每条都弹窗，2 级在 `trigger: "user"` 时放行，3 级静默——弹窗里会写明目标会话的标题。

---

## 八、任务生命周期

### `id` 的构成

```
{session}~{source}~{uuid}
   main  ~ my-app ~ 8f3c1e2a-…
```

可以当不透明字符串用，但它包含会话名——调试时看一眼就知道是哪个会话的任务。**不要自己拼这个格式**。

### 并发

**目标会话正在执行时，投递会被直接拒绝，不排队。**

```json
{"code":"ERR_SESSION_BUSY","message":"会话「外部任务」正在执行，现在不能投递；等它空闲后重试。"}
```

所以两个应用同时往 `main` 提交，第二个拿到的是 `409`，而不是排到后面。什么时候重试由你的应用决定——这比"排进去然后不知道等多久"更可控。

不同 `session` 之间互不影响，可以并行。

> 队列机制仍然存在（`queueLimitMs`，超时作废返回 `410`），但它只在"检查空闲"与"真正投递"之间的极短窗口里起作用，正常不会碰到。

### 没有幂等

**Relay 不认"同一个请求"，只认"一次调用"。** 重复提交同一个例子会产生两条任务，agent 会执行两次。

所以移动端断网重试、双击提交这类情况，**要由你的应用自己防**：提交前禁用按钮、记录已经拿到的 `id`、用 `202` 里的 `id` 继续取结果而不是重新提交。

### 什么时候会丢

| 情况 | 结果 |
|---|---|
| 等超时（`timeout` 到） | 任务继续，`id` 还能查 |
| 会话正忙（投递时） | 拒绝，`409`，没有创建任务 |
| 用户删了会话 | `id` 查不到，`404` |
| 结果超过 24 小时 | 从会话日志重建；日志也没了才 `404` |

---

## 九、传给 agent 的到底是什么

你提交的 `content` 不会原样成为用户消息，它被包装成一段 JSON：

```json
{
  "type": "external_request",
  "source": "my-app",
  "trigger": "user",
  "approved": true,
  "content": "把这段整理成三条待办"
}
```

写 prompt 时知道这一点很有用——比如你可以在 `content` 里写"这是我上一条里的附件"，模型也能看到 `source`，知道是哪个应用在说话。

### `trigger`　谁发起的

| 值 | 什么时候标 | 含义 |
|---|---|---|
| `user` | 用户点了按钮、在界面上敲了回车 | "这是用户要的" |
| `app` | 定时任务、后台同步、自动检查 | "这是应用自己要的" |

**别为了省一次确认就把后台任务标成 `user`。** 级别 2 下 `trigger: "user"` 会跳过确认框，标错等于绕过用户在后台执行东西——这也正是提示注入想要的效果。

### `approved`　这次调用被允许发生了

这个字段**由插件写入，应用传了也会被忽略**。它出现在消息里恒为 `true`——因为能进到 agent 的消息，本来就是被允许的。

`approved` 和 `trigger` 是两件事：**放行不等于署名**。用户点过「允许」不改变这条消息是后台发起的事实。

---

## 十、图片输入

`content` 是文字，图片单独放在 `images` 里，同一个请求一起发（头还是那个 `Authorization`）：

```json
{
  "content": "这张图里有几处问题？",
  "images": [
    {"mediaType": "image/png", "data": "<base64>"}
  ],
  "source": "my-app", "trigger": "user"
}
```

| 限制 | 值 |
|---|---|
| 张数 | 最多 4 张 |
| 类型 | `image/png` / `image/jpeg` / `image/webp` / `image/gif` |
| 单张大小 | base64 不超过 8MB |
| 请求体 | 不超过 12MB |

- `data` 是**标准 base64**，不要带 `data:image/png;base64,` 前缀
- 图片会存成引用，会话历史里不会重复存 base64
- 用 base64 而不是图片 URL：URL 需要 Host 替你去抓取，等于开了个"让本机访问任意地址"的口子

需要注意：

- **不是所有模型都收图。** 当前模型不支持时返回 `415 ERR_MODEL_NO_IMAGE`，请求不会进入对话。
- 图片和文字在同一个消息里，顺序是「文字包装 → 图片」。文字里可以用「这张图」「第一张」指代。
- 长对话里，**最老的图片会被主动卸载**（DSH 的图片卸载机制），之后模型看到的是占位文本。要反复用的图，存到工作区并在文字里给路径，比依赖对话记忆可靠。

---

## 十一、流式

```http
POST /x/relay/submit
Authorization: Bearer <token>
Content-Type: application/json

{"content":"…","stream":true,"trigger":"user","source":"…"}
```

### 事件表

| 事件 | data | 说明 |
|---|---|---|
| `accepted` | `{id, session, source}` | 已受理，之后才可能有内容 |
| `content` | `{id, text}` | 回答增量，**拼接即完整回答** |
| `reasoning` | `{id, text}` | 思考增量，可能不出现 |
| `error` | `{id, code, message}` | 错误，通常是最后一个事件 |
| `end` | `{id, status, content}` | 结束，`status` 为 `completed` \| `error` \| `timeout` \| `expired` |

### 时序

```
accepted → (reasoning…)? → (content…)* → end
```

`end` **已经带了完整 `content`**，所以你可以只读 `end`，也可以拼增量——两种都对。拼增量时不要重复追加 `end` 里的内容。

### 三个容易踩的点

- **准入失败不开流。** 凭证错、用户拒绝时返回的是普通 JSON，靠 `Content-Type` 区分（`application/json` 还是 `text/event-stream`）。
- **`timeout` 到只是断开流**，任务还在跑，之后仍能用 `id` 查结果。
- **没收到 `end` 不等于失败**，可能是网络断了。用 `id` 查一次再判断。

---

## 十二、错误码全表

### 请求阶段（没有创建任务，或任务没能投递）

| code | HTTP | 触发条件 | 该怎么做 |
|---|---|---|---|
| `ERR_REQUEST_JSON` | 400 | body 不是 JSON 对象 | 检查序列化 |
| `ERR_CONTENT` | 400 | `content` 为空或非字符串 | 补内容 |
| `ERR_SOURCE` | 400 | `source` 不符合 `[A-Za-z0-9_-]{1,64}` | 改名字 |
| `ERR_SESSION` | 400 | `session` 名字不合法 | 改名 |
| `ERR_TRIGGER` | 400 | `trigger` 不是 `user`/`app` | 改值 |
| `ERR_TIMEOUT` | 400 | `timeout` 不是正数 | 改值 |
| `ERR_IMAGE` | 400 | `images` 结构不对 | 检查结构 |
| `ERR_IMAGE_TYPE` | 400 | 图片类型不支持 | 转成 png/jpeg/webp/gif |
| `ERR_IMAGE_COUNT` | 400 | 超过 4 张 | 分开提交 |
| `ERR_IMAGE_SIZE` | 413 | 单张 base64 超过 8MB | 压缩 |
| `ERR_IMAGE_REJECTED` | 413 | 附件服务拒绝 | 压缩或换图 |
| `ERR_MODEL_NO_IMAGE` | 415 | 当前模型不支持图片 | 换模型或改发文字 |
| `ERR_INPUT_TOKEN` | 401 | 请求头没带 `Authorization: Bearer` | 补上头 |
| `ERR_SOURCE_UNKNOWN` | 401 | 这个 `source` 还没接入过 | 调用 `/enroll` 申请 |
| `ERR_TOKEN_MISMATCH` | 401 | token 和 `source` 不是一对 | 重读本地保存的 token；丢了在设置里重置 |
| `ERR_SOURCE_EXISTS` | 409 | 重复申请已接入的来源 | 让用户去设置里重置 token |
| `ERR_ORIGIN` | 403 | 预检的 `Origin` 不被接受 | 检查调用来源 |
| `ERR_ACCESS_DENIED` | 403 | 来源在禁止名单 | **不重试**，提示用户去设置解除 |
| `ERR_AUTH_DENIED` | 403 | 用户当场拒绝 | **不重试**，尊重它 |
| `ERR_AUTH_TIMEOUT` | 504 | 用户没来得及点 | 可以重试 |
| `ERR_AUTH_UNAVAILABLE` | 503 | 主机没有可用桌面 | **不重试** |
| `ERR_SESSION_NOT_FOUND` | 404 | 没有这个会话 id | 用 `/sessions` 重新取一次；**不要自己拼 id** |
| `ERR_SESSION_UNAVAILABLE` | 500 | 会话存在但恢复不起来 | 让用户在 DSH 里打开一次那个会话再试 |
| `ERR_SESSION_OUTSIDE_WORKSPACE` | 409 | 部署关掉了跨会话投递 | 改用 Relay 工作区里的会话 |
| `ERR_SESSION_BUSY` | 409 | 目标会话正在执行，未排队 | 等它空闲后重试，别立刻重发 |
| `ERR_QUEUE_EXPIRED` | 410 | 排队超过 10 分钟 | 可以重试一次 |
| `ERR_RESULT_NOT_FOUND` | 404 | 没有这个 `id` | 检查 `id`，别重投 |
| `ERR_NOT_FOUND` | 404 | 路径不存在 | 检查前缀 |
| `ERR_INTERNAL` | 500 | 插件内部错误 | 看日志，通常重试无用 |

### 任务阶段（任务执行完了但失败）

按 HTTP 是 `200`，body 里 `type: "error"`：

| code | 含义 |
|---|---|
| `ERR_TASK_FAILED` | agent 执行失败，看 `message` |
| `ERR_TURN_<状态>` | 这轮没有正常结束（比如被取消） |

**重试原则**：用户主动触发的请求，错误要让他看见并能重试；后台请求的错误要安静，但代码里留痕迹。

---

## 十三、版本与兼容

- 当前接口版本对应插件 `0.3.x`。
- `images` 从 `0.3.0` 起支持。`0.2.x` 收到 `images` 会忽略它——不会报错，只会当纯文本处理。**所以升级前别指望旧版本会提示你**。
- 服务端支持什么，没有单独的版本接口。实践上：发一张图试试，返回 `415` 说明支持图片但模型不收，返回 `200` 且回答里看得出图说明全通。
- 要探测服务在不在，用 `GET /health`。

---

## 十四、检查清单

```
□ source 固定、唯一、URL 安全，不依赖默认值
□ session 放的是会话 id，不是标题
□ 需要投递到用户会话时，先 /sessions 让用户选
□ 用户点的操作标 user，后台任务标 app
□ wait/stream 显式设了 timeout，且客户端 HTTP 超时 > 它
□ 收到 202 用同一个 id 继续取，不重复提交
□ 自己做了防重复（Relay 没有幂等）
□ 流式按 Content-Type 区分 JSON 与 SSE
□ 只读 end 事件，或拼增量（别两者都做）
□ 401 只重试一次，并且先清本地凭证
□ 403 / 503 不重试
□ 结构化输出有校验和一次重发
□ 图片做了压缩，单张不超过 8MB，一次不超过 4 张
□ 弹窗文案之外，别在界面上承诺"不会有弹窗"——级别是用户定的
```
