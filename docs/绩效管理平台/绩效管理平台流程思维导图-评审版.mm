<?xml version='1.0' encoding='utf-8'?>
<map version="1.0.1">
  <node TEXT="公司绩效管理平台｜Demo流程核对｜2026-12-07" ID="ROOT">
    <font NAME="PingFang SC" SIZE="18" BOLD="true" />
    <node TEXT="A 组织与权限" ID="N0002" POSITION="left">
      <node TEXT="A1 公司与测试身份" ID="N0003" FOLDED="true">
        <node TEXT="技术研发部：前端1、后端1、主管" ID="N0004" />
        <node TEXT="市场运营部：员工1、员工2、主管" ID="N0005" />
        <node TEXT="行政人事部：员工1、员工2、主管" ID="N0006" />
        <node TEXT="业务/职能分管领导、总经理、HR；共13个有效身份" ID="N0007" />
      </node>
      <node TEXT="A2 工作查看与绩效查看分开" ID="N0008" FOLDED="true">
        <node TEXT="员工：本人责任工作、授权共享工作；个人积分只看本人" ID="N0009" />
        <node TEXT="主管：本部门及原授权范围；分管看所辖部门" ID="N0010" />
        <node TEXT="HR/总经理：公司范围；绩效配置发布仅HR" ID="N0011" />
        <node TEXT="可看动态、可讨论，不等于可代提交、验收或打分" ID="N0012" />
      </node>
      <node TEXT="A3 项目组与共享" ID="N0013" FOLDED="true">
        <node TEXT="入口：左侧项目组 → 项目目录/成员/工作；页内新建或维护" ID="N0014" />
        <node TEXT="主管配本部门组；跨部门由对应分管或HR/总经理配置" ID="N0015" />
        <node TEXT="发起工作可选项目；只有参与/负责组或HR/总经理可选" ID="N0016" />
        <node TEXT="工作范围：责任人及指定协同成员（默认）/归属部门/项目组" ID="N0017" />
        <node TEXT="项目成员看项目公开工作；同部门不默认开放私有工作" ID="N0018" />
      </node>
    </node>
    <node TEXT="B 工作从哪里来" ID="N0019" POSITION="right">
      <node TEXT="B1 自发工作（默认免审批）" ID="N0020" FOLDED="true">
        <node TEXT="填内容、截止、成果要求、目录；项目与协同成员可选" ID="N0021" />
        <node TEXT="是否需要领导审批：默认不需要，依据线下沟通或HR制度选择" ID="N0022" />
        <node TEXT="不需要：申报 → 进行中 → 日志/进度 → 完成留档" ID="N0023" />
        <node TEXT="免审批不自动记分，不进入必须处理的领导审批队列" ID="N0024" />
        <node TEXT="需要：申报 → 待确认 → 上级确认 → 执行 → 提交成果 → 验收/评价" ID="N0025" />
        <node TEXT="旧工作不批量改；旧记录无审批字段时维持旧流程" ID="N0026" />
      </node>
      <node TEXT="B2 领导专项指派" ID="N0027" FOLDED="true">
        <node TEXT="主管选负责成员、目录、预算、期限并发布" ID="N0028" />
        <node TEXT="指定成员：发布后进行中；发起人和接收人都可看" ID="N0029" />
        <node TEXT="多人自动拆分同组个人任务，预算均分且总额守恒" ID="N0030" />
        <node TEXT="执行人记录日志/交付 → 上级验收 → 评价赋分" ID="N0031" />
      </node>
      <node TEXT="B3 任务大厅" ID="N0032" FOLDED="true">
        <node TEXT="发布时不指定负责人 → 待领取" ID="N0033" />
        <node TEXT="授权部门员工领取 → 唯一负责人 → 执行" ID="N0034" />
        <node TEXT="防止重复领取；领取后不能再当作未处理工作撤回" ID="N0035" />
      </node>
      <node TEXT="B4 市场计划" ID="N0036" FOLDED="true">
        <node TEXT="市场员工提交计划 → 生成本人进行中事项" ID="N0037" />
        <node TEXT="填报结果 → 待验收 → 上级验收 → 评价赋分" ID="N0038" />
        <node TEXT="当前市场计划没有自发工作的免审批选择" ID="N0039" />
      </node>
      <node TEXT="B5 周期模板" ID="N0040" FOLDED="true">
        <node TEXT="HR先配部门、类型、日/周/月、截止时分及成果要求" ID="N0041" />
        <node TEXT="用户明确点击生成/推进演示时钟后补齐当期任务" ID="N0042" />
        <node TEXT="同模板/员工/周期去重；停模板不撤销已生成事项" ID="N0043" />
        <node TEXT="研发周期交付用专项；市场可用计划；职能可用例行" ID="N0044" />
        <node TEXT="例行正常完成：免验收留档、正常0分；主管可按制度处理表现" ID="N0045" />
      </node>
    </node>
    <node TEXT="C 执行与跨部门协同" ID="N0046" POSITION="left">
      <node TEXT="C1 执行过程" ID="N0047" FOLDED="true">
        <node TEXT="进行中填写0—99进度及具体日志" ID="N0048" />
        <node TEXT="提交成果说明和模拟附件信息；历史各轮材料保留" ID="N0049" />
        <node TEXT="需验收事项：提交 → 待验收；通过 → 待评价/赋分" ID="N0050" />
        <node TEXT="验收退回 → 进行中补充 → 再次提交" ID="N0051" />
        <node TEXT="免审批自发：完成直接留档，不等于自动得分" ID="N0052" />
      </node>
      <node TEXT="C2 跨部门闭环" ID="N0053" FOLDED="true">
        <node TEXT="需求方选择其他部门执行人 → 提供方主管接收" ID="N0054" />
        <node TEXT="执行人交付 → 需求方验收/退回" ID="N0055" />
        <node TEXT="需求方与提供方主管分别评价 → 双方系数均值" ID="N0056" />
        <node TEXT="提供方主管按执行贡献赋分" ID="N0057" />
        <node TEXT="提供方反向评价需求方 → 需求方上级确认协调贡献" ID="N0058" />
        <node TEXT="协同成员只看本协同；不开放两部门所有工作或全员绩效" ID="N0059" />
      </node>
      <node TEXT="C3 提醒与延期" ID="N0060" FOLDED="true">
        <node TEXT="工作绑定发布时提前提醒、每日扣分和上限" ID="N0061" />
        <node TEXT="默认提前24小时；HR可发布1—168小时的新参数" ID="N0062" />
        <node TEXT="截止前申请延期 → 验收主管批准或拒绝" ID="N0063" />
        <node TEXT="审批中原截止不变；通过才更新截止日期" ID="N0064" />
        <node TEXT="当前待确认与进行中都可能按原截止触发超时扣分（待核对）" ID="N0065" />
        <node TEXT="超时自然日进一、按差额计扣、上限封顶；不重复计扣" ID="N0066" />
        <node TEXT="提交待验收后停止执行段扣分；演示没有后台定时服务" ID="N0067" />
      </node>
      <node TEXT="C4 动态与讨论" ID="N0068" FOLDED="true">
        <node TEXT="工作台原提醒与动态：按权限预览8条，按日分组" ID="N0069" />
        <node TEXT="可切全部/与我有关/项目/部门/协同，提醒单独页签" ID="N0070" />
        <node TEXT="查看全部抽屉：部门、项目、动作、日期、关键词筛选" ID="N0071" />
        <node TEXT="可打开详情讨论；讨论不改变办理责任或自动记分" ID="N0072" />
        <node TEXT="旁观成员看评价动作摘要，敏感评价正文脱敏" ID="N0073" />
        <node TEXT="同浏览器同源标签页自动同步；不同电脑没有联机同步" ID="N0074" />
      </node>
    </node>
    <node TEXT="D 撤回取消与回收站" ID="N0075" POSITION="right">
      <node TEXT="D1 撤回工作" ID="N0076" FOLDED="true">
        <node TEXT="原发起人且未有进度、领取、确认、成果、延期、评价或积分" ID="N0077" />
        <node TEXT="自发申报未处理、领导刚指派未处理均可撤回" ID="N0078" />
        <node TEXT="已撤回保留原记录；截止未到可重新发布" ID="N0079" />
      </node>
      <node TEXT="D2 撤回成果" ID="N0080" FOLDED="true">
        <node TEXT="执行人待验收且无评价/积分时可撤回提交" ID="N0081" />
        <node TEXT="返回进行中，原材料保留；验收后不允许自行撤回" ID="N0082" />
      </node>
      <node TEXT="D3 取消事项" ID="N0083" FOLDED="true">
        <node TEXT="已开展工作由有权发起人/验收主管取消并说明原因" ID="N0084" />
        <node TEXT="执行人不能自行取消领导派发的任务" ID="N0085" />
        <node TEXT="已有成果积分不直接取消；仅有超时扣分可取消但保留扣分" ID="N0086" />
      </node>
      <node TEXT="D4 删除与恢复" ID="N0087" FOLDED="true">
        <node TEXT="仅已撤回/已取消且无积分时可移入回收站" ID="N0088" />
        <node TEXT="软删除从正常列表/动态隐藏，内容与历史保留" ID="N0089" />
        <node TEXT="有权发起人/验收人或HR/总经理可恢复" ID="N0090" />
        <node TEXT="恢复仍为已撤回或已取消，不自动重启；不提供永久删除" ID="N0091" />
      </node>
    </node>
    <node TEXT="E 积分与申诉" ID="N0092" POSITION="left">
      <node TEXT="E1 记录不等于记分" ID="N0093" FOLDED="true">
        <node TEXT="正常例行和免审批自发完成不自动入账" ID="N0094" />
        <node TEXT="有授权的主管可事后对免审批自发单独评价赋分" ID="N0095" />
        <node TEXT="目录快照约束本任务区间，禁止同一事项重复评分" ID="N0096" />
      </node>
      <node TEXT="E2 条线口径" ID="N0097" FOLDED="true">
        <node TEXT="职能/市场：S = 100 + 有效调整" ID="N0098" />
        <node TEXT="例行表现：正向5—20、负向−5至−1、正常0，并受目录区间约束" ID="N0099" />
        <node TEXT="研发：工作量W独立；五维80—120等权得K，S = K × 100" ID="N0100" />
        <node TEXT="研发超时调整Δ单列，不再次重复并入K" ID="N0101" />
        <node TEXT="管理者：O/P合成60%/40%仅预览；正式聚合待确认" ID="N0102" />
      </node>
      <node TEXT="E3 申诉复核" ID="N0103" FOLDED="true">
        <node TEXT="员工对本人未冲正的积分明细提出理由" ID="N0104" />
        <node TEXT="无利益冲突的HR或总经理复核；本人/原评分人不能独立终审" ID="N0105" />
        <node TEXT="维持原分：保留结论；调分：原账不改，追加冲正及更正" ID="N0106" />
        <node TEXT="保留依据与关联原记录，员工再核对结果" ID="N0107" />
      </node>
    </node>
    <node TEXT="F 周期核对与归档" ID="N0108" POSITION="left">
      <node TEXT="F1 HR检查缺项" ID="N0109" FOLDED="true">
        <node TEXT="待确认、待验收、待评价/赋分须处理" ID="N0110" />
        <node TEXT="待批延期、未解决申诉、未完成协同反评/贡献赋分须处理" ID="N0111" />
        <node TEXT="当前进行中任务本身不阻断封账；是否跨期及计分需评审" ID="N0112" />
      </node>
      <node TEXT="F2 员工确认与封账" ID="N0113" FOLDED="true">
        <node TEXT="HR开始核对 → 各有效员工确认本人结果" ID="N0114" />
        <node TEXT="核对阶段业务只读，申诉/复核仍按权限办理" ID="N0115" />
        <node TEXT="全部确认且无阻断 → HR审定封账 → V1只读快照" ID="N0116" />
        <node TEXT="HR授权重开 → 修正并重新确认 → 新版本；旧快照保留" ID="N0117" />
        <node TEXT="当前Demo固定2026年12月，正式跨月周期未实现" ID="N0118" />
      </node>
    </node>
    <node TEXT="G HR配置与版本" ID="N0119" POSITION="right">
      <node TEXT="G1 可配置" ID="N0120" FOLDED="true">
        <node TEXT="目录：新增/编辑/启停、三级分类、条线、默认W及调整区间" ID="N0121" />
        <node TEXT="模板：三部门、任务类型、日周月、生成日截止时分、工作及成果要求" ID="N0122" />
        <node TEXT="提醒超时：提前小时、每日扣分、单任务上限" ID="N0123" />
        <node TEXT="发布记录：操作者、版本、发布前后参数，可随备份恢复" ID="N0124" />
      </node>
      <node TEXT="G2 保护历史" ID="N0125" FOLDED="true">
        <node TEXT="仅HR发布；核对/封账期不可直接改配置" ID="N0126" />
        <node TEXT="新工作绑定新目录/规则，旧工作保留快照" ID="N0127" />
        <node TEXT="启用模板引用目录时先停模板才能停目录" ID="N0128" />
        <node TEXT="编辑版本已过期时拒绝覆盖，不假保存" ID="N0129" />
        <node TEXT="发布配置不自动生成工作，需用户另行点击生成" ID="N0130" />
      </node>
      <node TEXT="G3 当前固定" ID="N0131" FOLDED="true">
        <node TEXT="八个一级板块；完整HR目录参数仍需补齐" ID="N0132" />
        <node TEXT="五维量表与折算、管理者60/40、自然日日历尚未开放编辑" ID="N0133" />
        <node TEXT="组织账号为演示主数据；配置页只提供组织查看入口" ID="N0134" />
        <node TEXT="周/月模板目前用生成日+时分截止，不是自动周末/月末截止" ID="N0135" />
      </node>
    </node>
    <node TEXT="H 当前Demo边界" ID="N0136" POSITION="left">
      <node TEXT="H1 当前运行" ID="N0137" FOLDED="true">
        <node TEXT="纯前端、虚构身份切换、浏览器本地保存" ID="N0138" />
        <node TEXT="默认空白工作环境，保留部门账号和配置" ID="N0139" />
        <node TEXT="用户新建记录刷新后保留，本轮不再清理或塞样例" ID="N0140" />
        <node TEXT="备份导入导出；草稿按账号保存；模拟附件仅名称和大小" ID="N0141" />
      </node>
      <node TEXT="H2 正式阶段另做" ID="N0142" FOLDED="true">
        <node TEXT="服务端鉴权、数据库、跨设备协作、消息推送与后台调度" ID="N0143" />
        <node TEXT="真实组织对接、完整HR目录、季度/半年度/年度与跨月规则" ID="N0144" />
        <node TEXT="薪酬兑现、真实附件存储与生产审计" ID="N0145" />
      </node>
    </node>
    <node TEXT="I 待你确认的需求" ID="N0146" POSITION="left">
      <node TEXT="Q1 免审批是否只免立项，还是连成果验收一起免？" ID="N0147" FOLDED="true">
        <node TEXT="当前免审批自发可直接完成；选需审批则仍走确认及成果验收。" ID="N0148" />
      </node>
      <node TEXT="Q2 免审批自发是否允许主管事后评分？" ID="N0149" FOLDED="true">
        <node TEXT="当前允许授权主管单独评分；完成本身不自动加分。" ID="N0150" />
      </node>
      <node TEXT="Q3 市场计划也要默认免审批吗？" ID="N0151" FOLDED="true">
        <node TEXT="当前只有自发工作有选择，市场计划仍需成果验收。" ID="N0152" />
      </node>
      <node TEXT="Q4 日志型工作及待审批期间是否都要扣超时分？" ID="N0153" FOLDED="true">
        <node TEXT="当前待确认/进行中都可能按原截止触发超时计扣。" ID="N0154" />
      </node>
      <node TEXT="Q5 完成留档后，员工能否追加或更正日志？" ID="N0155" FOLDED="true">
        <node TEXT="当前不能直接改原进度/成果，可继续按权限讨论；若开放修改建议保留版本。" ID="N0156" />
      </node>
      <node TEXT="Q6 同部门工作默认公开，还是逐项选择？" ID="N0157" FOLDED="true">
        <node TEXT="当前默认责任人与指定协同成员；部门公开需发起时选择。" ID="N0158" />
      </node>
      <node TEXT="Q7 小额跨部门协作也必须双方评价加反评吗？" ID="N0159" FOLDED="true">
        <node TEXT="当前完整协同闭环较重，未完成反评/贡献赋分会阻断封账。" ID="N0160" />
      </node>
      <node TEXT="Q8 在办任务跨月以及未完成例行工作如何结算？" ID="N0161" FOLDED="true">
        <node TEXT="当前进行中本身不阻断封账，且只有固定12月演示周期，正式规则待确认。" ID="N0162" />
      </node>
      <node TEXT="Q9 是否需要HR全局强制/默认审批策略？" ID="N0163" FOLDED="true">
        <node TEXT="当前依据线下沟通由发起人选择，没有HR全局强制配置。" ID="N0164" />
      </node>
      <node TEXT="Q10 计分目录、量表和管理者合成是否认可当前口径？" ID="N0165" FOLDED="true">
        <node TEXT="目录可编辑；量表及60/40暂固定，完整HR条目和正式聚合仍需确认。" ID="N0166" />
      </node>
    </node>
  </node>
</map>