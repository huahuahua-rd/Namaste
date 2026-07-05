import { useEffect, useMemo, useState } from 'react'
import './App.css'

type SourceFile = {
  name: string
  text: string
}

type Message = {
  id: string
  source: string
  sender: string
  text: string
  timestamp: string
  dateLabel: string
  isoDate?: string
}

type ItemCategory = 'expectation' | 'todo' | 'follow-up' | 'decision' | 'risk'

type InsightItem = {
  id: string
  category: ItemCategory
  title: string
  detail: string
  sender: string
  dueLabel?: string
  dueIso?: string
  projectTags: string[]
}

type PersonInsight = {
  name: string
  messageCount: number
  latestTouchpoint: string
  posture: string
  energy: string
  attention: string[]
  evidence: string[]
}

type ProjectInsight = {
  name: string
  summary: string
  openCount: number
  riskCount: number
  decisionCount: number
  dueLabel?: string
}

type TimelineEntry = {
  id: string
  label: string
  dateLabel: string
  isoDate?: string
  kind: 'deadline' | 'event' | 'follow-up'
  source: string
}

const STORAGE_KEY = 'namaste-ops-workspace-v1'

const starterPlaybook = [
  {
    title: '先穩住決策節奏',
    body: '把週會、日清、交接窗口和 Deadline 公開化，先讓所有人知道誰決定、誰執行、何時回報。',
  },
  {
    title: '把權責從模糊變成可追',
    body: '你過去強項是流程、數據、跨部門協作。這個產業雖新，但管理基本功是一樣的，先建責任歸屬表比先懂全部產業細節更重要。',
  },
  {
    title: '用分組而不是分家',
    body: '家具、廣告、網站、清潔產品要以成果分組，不要讓人只守自己的職能，避免品牌和部門各自為政。',
  },
  {
    title: '優先看風險交接',
    body: '目前最脆弱的是離職交接、投廣節奏、素材審核與外包切換。這些都要在第一週可視化。',
  },
]

const defaultManualBoard = {
  ownerExpectations: [
    '重大素材與對外訊息需要提升審核層級，不要單點決策。',
    '組織調整要先穩住團隊，再逐步重配品牌與職責。',
    '關鍵 deadline 要明確到日期，避免口頭追蹤失真。',
  ],
  operatingCadence: [
    '每日 15 分鐘站會：異常、當日優先級、阻塞點。',
    '每週營運會：待辦、風險、決議、跨組協作。',
    '每週一次人員狀態盤點：情緒、負荷、交接、風險人才。',
  ],
}

const projectKeywordMap = [
  { name: '家具事業', keywords: ['家具', '沙發', '茶几', '有肉', '體驗會', '圓弧', '帶看'] },
  { name: '廣告行銷', keywords: ['投廣', '廣告', '素材', '貼文', '問卷', '嘖嘖', '名單', 'kol', 'koc', '關鍵字', 'pmax'] },
  { name: '網站設計', keywords: ['網站', '官網', 'logo', 'cis', '設計', '頁面'] },
  { name: '清潔產品', keywords: ['清潔', '海洋', '寵物'] },
  { name: '組織交接', keywords: ['離職', '交接', '主管', '分工', '權責', '招募', '新人'] },
]

const categoryRules: { category: ItemCategory; keywords: string[] }[] = [
  { category: 'risk', keywords: ['風險', '擔心', '來不及', '問題', '延後', '離職', '爆炸', '不確定', '沒人', '異常'] },
  { category: 'decision', keywords: ['決策', '決定', '確定', '先這樣', '目標', '直接', '可以按', '不用慰留'] },
  { category: 'follow-up', keywords: ['追蹤', '確認', '回覆', '同步', '更新', '對一下', 'memo', '回報'] },
  { category: 'todo', keywords: ['要', '安排', '處理', '整理', '交接', '討論', '建立', '準備', '請', '提供'] },
  { category: 'expectation', keywords: ['希望', '不能', '需要', '應該', '先不要', '先穩定', '落實', '必須'] },
]

const sampleScenario = `2026/07/03（五）
18:44\t老闆\t週一 9:30 新人到，請先穩住團隊，再釐清各品牌分工與交接窗口
18:45\t你\t好，我會先把待辦、風險、交接清單和週會節奏整理出來
19:04\t老闆\t海洋品牌先完整交接，現階段先不要把職責講得太死，後續可能跨品牌協作
19:32\t老闆\t如果設計主管能提早交接，我希望 7/31 完成離場，不要拖到 8/31
19:41\t你\t下週我會同步請大家準備更詳細的交接清單，避免有新炸彈要拆
`

function parseLineExport(text: string, source: string): Message[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const messages: Message[] = []
  let currentDateLabel = ''
  let currentIsoDate = ''
  let currentMessage: Message | null = null

  const pushCurrent = () => {
    if (currentMessage && currentMessage.text.trim()) {
      messages.push({
        ...currentMessage,
        text: currentMessage.text.trim(),
      })
    }
    currentMessage = null
  }

  for (const line of lines) {
    const dateMatch = line.match(/^(\d{4})\/(\d{2})\/(\d{2})/)
    if (dateMatch) {
      pushCurrent()
      const [, year, month, day] = dateMatch
      currentDateLabel = `${year}/${month}/${day}`
      currentIsoDate = `${year}-${month}-${day}`
      continue
    }

    const messageMatch = line.match(/^(\d{2}:\d{2})\t(.+?)\t([\s\S]*)$/)
    if (messageMatch) {
      pushCurrent()
      const [, timestamp, sender, content] = messageMatch
      currentMessage = {
        id: `${source}-${currentIsoDate}-${timestamp}-${messages.length}`,
        source,
        sender: sender.trim() || '未命名',
        text: content,
        timestamp,
        dateLabel: currentDateLabel,
        isoDate: currentIsoDate,
      }
      continue
    }

    if (currentMessage) {
      currentMessage.text += `\n${line}`
    }
  }

  pushCurrent()
  return messages.filter((message) => !message.text.includes('[照片]') || message.text.length > 4)
}

function detectProjects(text: string): string[] {
  return projectKeywordMap
    .filter((project) => project.keywords.some((keyword) => text.includes(keyword)))
    .map((project) => project.name)
}

function inferCategory(text: string): ItemCategory | null {
  for (const rule of categoryRules) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) {
      return rule.category
    }
  }
  return null
}

function findDueDate(message: Message): { dueLabel?: string; dueIso?: string } {
  const explicitDate = message.text.match(/(\d{1,2})\/(\d{1,2})/)
  if (explicitDate && message.isoDate) {
    const [, monthText, dayText] = explicitDate
    const year = Number(message.isoDate.slice(0, 4))
    const month = Number(monthText)
    const day = Number(dayText)
    const due = new Date(year, month - 1, day)
    return {
      dueLabel: `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`,
      dueIso: due.toISOString().slice(0, 10),
    }
  }

  if (message.text.includes('週一') && message.isoDate) {
    const base = new Date(`${message.isoDate}T00:00:00`)
    const offset = (8 - base.getDay()) % 7 || 7
    const nextMonday = new Date(base)
    nextMonday.setDate(base.getDate() + offset)
    return {
      dueLabel: `${nextMonday.getFullYear()}/${String(nextMonday.getMonth() + 1).padStart(2, '0')}/${String(nextMonday.getDate()).padStart(2, '0')}`,
      dueIso: nextMonday.toISOString().slice(0, 10),
    }
  }

  return {}
}

function summariseTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').replace(/["「」]/g, '').trim()
  return cleaned.length > 34 ? `${cleaned.slice(0, 34)}…` : cleaned
}

function collectInsights(messages: Message[]) {
  const items: InsightItem[] = []

  for (const message of messages) {
    const category = inferCategory(message.text)
    if (!category) continue

    const due = findDueDate(message)
    items.push({
      id: message.id,
      category,
      title: summariseTitle(message.text),
      detail: message.text,
      sender: message.sender,
      dueLabel: due.dueLabel,
      dueIso: due.dueIso,
      projectTags: detectProjects(message.text),
    })
  }

  return items
}

function collectPeople(messages: Message[]): PersonInsight[] {
  const grouped = new Map<string, Message[]>()

  for (const message of messages) {
    const bucket = grouped.get(message.sender) ?? []
    bucket.push(message)
    grouped.set(message.sender, bucket)
  }

  return [...grouped.entries()]
    .map(([name, personMessages]) => {
      const text = personMessages.map((message) => message.text).join('\n')
      const attention = new Set<string>()

      if (text.includes('離職') || text.includes('交接')) attention.add('職務異動與交接敏感')
      if (text.includes('擔心') || text.includes('來不及') || text.includes('風險')) attention.add('風險感知高')
      if (text.includes('支持') || text.includes('一起加油')) attention.add('願意協作與支持')
      if (text.includes('爆炸') || text.includes('失眠') || text.includes('生病') || text.includes('打點滴')) attention.add('可能處於高壓或過載')
      if (text.includes('分工') || text.includes('權責')) attention.add('在意分工與邊界')

      let posture = '穩定執行'
      if (text.includes('希望') || text.includes('不能') || text.includes('需要')) posture = '高期待 / 高控制'
      if (text.includes('支持') || text.includes('沒問題')) posture = '支持協作'
      if (text.includes('擔心') || text.includes('不確定')) posture = '風險警覺'

      let energy = '中'
      if (text.includes('爆炸') || text.includes('失眠') || text.includes('打點滴')) energy = '偏低'
      if (text.includes('期待') || text.includes('沒問題') || text.includes('一起加油')) energy = '偏高'

      return {
        name,
        messageCount: personMessages.length,
        latestTouchpoint: `${personMessages.at(-1)?.dateLabel ?? ''} ${personMessages.at(-1)?.timestamp ?? ''}`.trim(),
        posture,
        energy,
        attention: [...attention].slice(0, 4),
        evidence: personMessages.slice(-2).map((message) => summariseTitle(message.text)),
      }
    })
    .sort((left, right) => right.messageCount - left.messageCount)
}

function collectProjects(items: InsightItem[]): ProjectInsight[] {
  const grouped = new Map<string, InsightItem[]>()

  for (const item of items) {
    for (const projectName of item.projectTags) {
      const bucket = grouped.get(projectName) ?? []
      bucket.push(item)
      grouped.set(projectName, bucket)
    }
  }

  return [...grouped.entries()].map(([name, projectItems]) => {
    const nearestDue = projectItems
      .filter((item) => item.dueIso)
      .sort((left, right) => (left.dueIso ?? '').localeCompare(right.dueIso ?? ''))[0]

    return {
      name,
      summary: `${projectItems[0]?.sender ?? '團隊'} 最近聚焦於 ${projectItems[0]?.title ?? '待梳理議題'}`,
      openCount: projectItems.filter((item) => item.category === 'todo' || item.category === 'follow-up').length,
      riskCount: projectItems.filter((item) => item.category === 'risk').length,
      decisionCount: projectItems.filter((item) => item.category === 'decision').length,
      dueLabel: nearestDue?.dueLabel,
    }
  })
}

function collectTimeline(messages: Message[], items: InsightItem[]): TimelineEntry[] {
  const timeline: TimelineEntry[] = []

  for (const item of items.filter((entry) => entry.dueLabel)) {
    timeline.push({
      id: `item-${item.id}`,
      label: item.title,
      dateLabel: item.dueLabel ?? '',
      isoDate: item.dueIso,
      kind: item.category === 'risk' ? 'deadline' : 'follow-up',
      source: item.sender,
    })
  }

  for (const message of messages) {
    if (!message.dateLabel) continue
    if (!message.text.includes('會議') && !message.text.includes('到職') && !message.text.includes('面試')) {
      continue
    }

    timeline.push({
      id: `message-${message.id}`,
      label: summariseTitle(message.text),
      dateLabel: message.dateLabel,
      isoDate: message.isoDate,
      kind: 'event',
      source: message.sender,
    })
  }

  return timeline
    .sort((left, right) => (left.isoDate ?? '9999-99-99').localeCompare(right.isoDate ?? '9999-99-99'))
    .slice(0, 18)
}

function downloadSummary(items: InsightItem[], people: PersonInsight[], projects: ProjectInsight[], timeline: TimelineEntry[]) {
  const body = [
    '# Namaste 營運總覽',
    '',
    '## 老闆期待 / 管理節奏',
    ...defaultManualBoard.ownerExpectations.map((line) => `- ${line}`),
    '',
    '## 待辦與追蹤',
    ...items
      .filter((item) => item.category === 'todo' || item.category === 'follow-up')
      .slice(0, 20)
      .map((item) => `- [${item.category}] ${item.title}${item.dueLabel ? ` (${item.dueLabel})` : ''}`),
    '',
    '## 風險與決議',
    ...items
      .filter((item) => item.category === 'risk' || item.category === 'decision')
      .slice(0, 20)
      .map((item) => `- [${item.category}] ${item.title}`),
    '',
    '## 人員觀察',
    ...people.map((person) => `- ${person.name}: ${person.posture} / 能量 ${person.energy} / ${person.attention.join('、') || '待補觀察'}`),
    '',
    '## 專案盤點',
    ...projects.map((project) => `- ${project.name}: 待辦 ${project.openCount}，風險 ${project.riskCount}，決議 ${project.decisionCount}`),
    '',
    '## 時間線',
    ...timeline.map((entry) => `- ${entry.dateLabel}: ${entry.label}`),
  ].join('\n')

  const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'namaste-ops-summary.md'
  link.click()
  URL.revokeObjectURL(url)
}

function App() {
  const [sources, setSources] = useState<SourceFile[]>([])
  const [selectedProject, setSelectedProject] = useState('全部')

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return
    try {
      setSources(JSON.parse(saved) as SourceFile[])
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sources))
  }, [sources])

  const messages = useMemo(
    () => sources.flatMap((source) => parseLineExport(source.text, source.name)),
    [sources],
  )
  const items = useMemo(() => collectInsights(messages), [messages])
  const people = useMemo(() => collectPeople(messages), [messages])
  const projects = useMemo(() => collectProjects(items), [items])
  const timeline = useMemo(() => collectTimeline(messages, items), [messages, items])

  const projectOptions = ['全部', ...projects.map((project) => project.name)]

  const filteredItems = useMemo(() => {
    if (selectedProject === '全部') return items
    return items.filter((item) => item.projectTags.includes(selectedProject))
  }, [items, selectedProject])

  const groupedItems: Record<ItemCategory, InsightItem[]> = {
    expectation: filteredItems.filter((item) => item.category === 'expectation').slice(0, 8),
    todo: filteredItems.filter((item) => item.category === 'todo').slice(0, 8),
    'follow-up': filteredItems.filter((item) => item.category === 'follow-up').slice(0, 8),
    decision: filteredItems.filter((item) => item.category === 'decision').slice(0, 8),
    risk: filteredItems.filter((item) => item.category === 'risk').slice(0, 8),
  }

  const stats = [
    { label: '已載入對話', value: String(sources.length).padStart(2, '0') },
    { label: '解析訊息', value: String(messages.length).padStart(2, '0') },
    { label: '待辦 / 追蹤', value: String(items.filter((item) => item.category === 'todo' || item.category === 'follow-up').length).padStart(2, '0') },
    { label: '風險 / 決議', value: String(items.filter((item) => item.category === 'risk' || item.category === 'decision').length).padStart(2, '0') },
  ]

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    const loaded = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        text: await file.text(),
      })),
    )

    setSources((current) => {
      const merged = [...current]
      for (const source of loaded) {
        const index = merged.findIndex((item) => item.name === source.name)
        if (index >= 0) {
          merged[index] = source
        } else {
          merged.push(source)
        }
      }
      return merged
    })

    event.target.value = ''
  }

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Namaste Operations Bridge</p>
          <h1>把 LINE 對話，轉成你接手營運長角色的落地作戰台</h1>
          <p className="hero-description">
            這個版本專門為你現在的情境設計：新產業、新團隊、多品牌、多群組、多人異動。網站會在瀏覽器本機解析
            LINE 匯出檔，整理老闆期待、待辦、追蹤、決議、風險、人物狀態與時間線，不把敏感聊天資料送到外部伺服器。
          </p>
          <div className="hero-actions">
            <label className="primary-action">
              上傳 LINE 對話
              <input type="file" accept=".txt,text/plain" multiple onChange={handleUpload} />
            </label>
            <button
              type="button"
              className="secondary-action"
              onClick={() => setSources([{ name: 'starter-scenario.txt', text: sampleScenario }])}
            >
              載入示範情境
            </button>
            <button
              type="button"
              className="ghost-action"
              onClick={() => downloadSummary(items, people, projects, timeline)}
              disabled={!messages.length}
            >
              匯出營運摘要
            </button>
          </div>
        </div>

        <aside className="hero-aside">
          <div className="signal-card">
            <span>你的管理優勢</span>
            <strong>流程梳理、數據節奏、跨部門落地</strong>
            <p>你的履歷最適合先建立營運節奏與責任清單，再逐步補產業知識。</p>
          </div>
          <div className="signal-card warm">
            <span>目前最該先穩住</span>
            <strong>離職交接、投廣節奏、素材審核、跨品牌分工</strong>
            <p>這四塊在你提供的聊天脈絡裡，已經是最明顯的管理風險源。</p>
          </div>
        </aside>
      </section>

      <section className="stats-grid">
        {stats.map((stat) => (
          <article key={stat.label} className="stat-card">
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
          </article>
        ))}
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">第一週打法</p>
          <h2>用你原本擅長的方式進場，不用先把產業全部學完</h2>
        </div>
      </section>

      <section className="playbook-grid">
        {starterPlaybook.map((step) => (
          <article key={step.title} className="playbook-card">
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </article>
        ))}
      </section>

      <section className="section-heading split">
        <div>
          <p className="eyebrow">Conversation OS</p>
          <h2>老闆期待、待辦、追蹤、決議、風險</h2>
        </div>
        <div className="project-filter">
          {projectOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={option === selectedProject ? 'filter-chip active' : 'filter-chip'}
              onClick={() => setSelectedProject(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </section>

      <section className="ops-grid">
        <article className="lane-card">
          <header>
            <h3>老闆期待</h3>
            <span>{groupedItems.expectation.length + defaultManualBoard.ownerExpectations.length}</span>
          </header>
          <div className="manual-list">
            {defaultManualBoard.ownerExpectations.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          {groupedItems.expectation.map((item) => (
            <div key={item.id} className="item-card expectation">
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
            </div>
          ))}
        </article>

        <article className="lane-card">
          <header>
            <h3>待辦事項</h3>
            <span>{groupedItems.todo.length}</span>
          </header>
          {groupedItems.todo.map((item) => (
            <div key={item.id} className="item-card todo">
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
              <small>{item.dueLabel ? `期限 ${item.dueLabel}` : `來源 ${item.sender}`}</small>
            </div>
          ))}
        </article>

        <article className="lane-card">
          <header>
            <h3>追蹤事項</h3>
            <span>{groupedItems['follow-up'].length}</span>
          </header>
          {groupedItems['follow-up'].map((item) => (
            <div key={item.id} className="item-card follow-up">
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
              <small>{item.dueLabel ? `下次檢查 ${item.dueLabel}` : `來源 ${item.sender}`}</small>
            </div>
          ))}
        </article>

        <article className="lane-card">
          <header>
            <h3>決議事項</h3>
            <span>{groupedItems.decision.length}</span>
          </header>
          {groupedItems.decision.map((item) => (
            <div key={item.id} className="item-card decision">
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
            </div>
          ))}
        </article>

        <article className="lane-card">
          <header>
            <h3>風險事項</h3>
            <span>{groupedItems.risk.length}</span>
          </header>
          {groupedItems.risk.map((item) => (
            <div key={item.id} className="item-card risk">
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
              <small>{item.dueLabel ? `關鍵時間 ${item.dueLabel}` : `來源 ${item.sender}`}</small>
            </div>
          ))}
        </article>
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">People Radar</p>
          <h2>不同人員的狀態、性格、注意事項</h2>
        </div>
      </section>

      <section className="people-grid">
        {people.slice(0, 8).map((person) => (
          <article key={person.name} className="person-card">
            <header>
              <h3>{person.name}</h3>
              <span>{person.messageCount} 則</span>
            </header>
            <p className="person-meta">姿態：{person.posture}</p>
            <p className="person-meta">能量：{person.energy}</p>
            <p className="person-meta">最近互動：{person.latestTouchpoint || '尚無'}</p>
            <div className="tag-row">
              {person.attention.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>
            <div className="evidence-list">
              {person.evidence.map((evidence) => (
                <p key={evidence}>{evidence}</p>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">Project Cockpit</p>
          <h2>跨群組專案與品牌營運盤點</h2>
        </div>
      </section>

      <section className="projects-grid">
        {projects.map((project) => (
          <article key={project.name} className="project-card">
            <header>
              <h3>{project.name}</h3>
              <span>{project.dueLabel ? `最近期限 ${project.dueLabel}` : '持續追蹤'}</span>
            </header>
            <p>{project.summary}</p>
            <div className="project-metrics">
              <div>
                <strong>{String(project.openCount).padStart(2, '0')}</strong>
                <span>待辦 / 追蹤</span>
              </div>
              <div>
                <strong>{String(project.riskCount).padStart(2, '0')}</strong>
                <span>風險</span>
              </div>
              <div>
                <strong>{String(project.decisionCount).padStart(2, '0')}</strong>
                <span>決議</span>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">Timeline</p>
          <h2>把時間線說清楚，讓組織不再只靠記憶運作</h2>
        </div>
      </section>

      <section className="timeline-list">
        {timeline.map((entry) => (
          <article key={entry.id} className={`timeline-card ${entry.kind}`}>
            <span>{entry.dateLabel}</span>
            <strong>{entry.label}</strong>
            <p>{entry.source}</p>
          </article>
        ))}
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">Operating Cadence</p>
          <h2>其他有助於你落地營運管理的功能設計</h2>
        </div>
      </section>

      <section className="cadence-grid">
        {defaultManualBoard.operatingCadence.map((line) => (
          <article key={line} className="cadence-card">
            <p>{line}</p>
          </article>
        ))}
        <article className="cadence-card">
          <p>上傳新對話後自動補到現有工作台，方便你持續滾動更新。</p>
        </article>
        <article className="cadence-card">
          <p>本機儲存，不上傳伺服器，適合先在敏感交接期使用。</p>
        </article>
        <article className="cadence-card">
          <p>可匯出營運摘要 Markdown，方便丟進 Notion、Google Docs 或週會紀錄。</p>
        </article>
      </section>
    </main>
  )
}

export default App
