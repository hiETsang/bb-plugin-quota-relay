# Quota Relay - 订阅额度耗尽后的单线程接力
TypeScript + bb Plugin SDK 0.6.255 + Zod + Node test

<directory>
skills/ - 插件诊断说明（1 子目录 quota-relay）
</directory>
<config>
package.json - SDK 版本、服务端入口和市场分类
package-lock.json - npm 依赖快照
tsconfig.json - 无输出类型检查，打包交给 bb
</config>

server.ts 接收失败与空闲事件，按用户指定线程和顺序核对队列与候选平台。派发前持久化状态，未知结果停止，防止重复写入。状态命令只读。
relay.test.ts 通过 SDK 测试宿主模拟服务商与重试队列，验证真实插件事件入口。
README.md 记录配置、权限与故障恢复，PLUGIN_OVERVIEW.md 为社区列表文案，LICENSE 保留上游 MIT 署名。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
