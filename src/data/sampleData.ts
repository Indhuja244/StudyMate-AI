import type {
  Conversation,
  QuizSet,
  StructuredNote,
  StudyDocument,
  StudyTask,
  UserProfile,
  AppSettings,
} from '../types';

export const STUDENT_AVATAR_URL =
  '/src/assets/images/avatar_student_profile_1798642427069.jpg';

export const DASHBOARD_BANNER_URL =
  '/src/assets/images/dashboard_study_banner_1798642426577.jpg';

export const TUTOR_MASCOT_URL =
  '/src/assets/images/tutor_mascot_card_1798701862844.jpg';

export const INITIAL_USER: UserProfile = {
  name: 'Maya Patel',
  email: 'maya.patel@university.edu',
  level: 'Undergraduate · Year 2',
  major: 'Computer Science & Economics',
  avatarUrl: STUDENT_AVATAR_URL,
  dailyGoalMinutes: 120,
};

export const INITIAL_SETTINGS: AppSettings = {
  tutorStyle: 'clear',
  systemInstruction:
    'You are StudyMate AI, an encouraging academic tutor. Explain difficult ideas in clear, plain language first, then add precise definitions, worked examples, and concise follow-up questions to check understanding.',
  enterToSend: true,
  showFollowUps: true,
};

export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-binary-search',
    title: 'Binary Search & Time Complexity',
    subject: 'Computer Science',
    updatedAt: 'Today, 09:40 AM',
    messages: [
      {
        id: 'm-bs-1',
        role: 'user',
        content:
          'Explain how binary search works and why its time complexity is O(log n). Show a simple Python example.',
        timestamp: '09:38 AM',
      },
      {
        id: 'm-bs-2',
        role: 'assistant',
        timestamp: '09:38 AM',
        sourceNote: 'Sample response',
        content: `### Binary Search in Simple Terms

Binary search finds a target value inside a **sorted** list by repeatedly cutting the remaining search range in half. Instead of checking every element one by one, it compares the target with the middle element and discards whichever half cannot contain the answer.

#### Why is it O(log n)?

Suppose you start with \`n\` elements. After each comparison, half of the elements are eliminated:

- Step 1: \`n / 2\` items left
- Step 2: \`n / 4\` items left
- Step k: \`n / 2^k\` items left

The search ends when only 1 item remains (\`n / 2^k = 1\`). Solving for \`k\` gives \`k = log₂(n)\`. That means even for **1,000,000** sorted items, binary search needs at most **20 comparisons**.

#### Step-by-Step Python Implementation

\`\`\`python
def binary_search(nums: list[int], target: int) -> int:
    left = 0
    right = len(nums) - 1

    while left <= right:
        mid = left + (right - left) // 2

        if nums[mid] == target:
            return mid          # Target found
        elif nums[mid] < target:
            left = mid + 1      # Search the right half
        else:
            right = mid - 1     # Search the left half

    return -1                   # Target not in list

print(binary_search([2, 5, 8, 12, 16, 23, 38], 16))  # Output: 4
\`\`\`

#### Key Requirement to Remember

| Property | Complexity |
| :--- | :--- |
| Best case | O(1) — target is the middle item |
| Average & Worst case | O(log n) |
| Space (iterative) | O(1) |
| Prerequisite | Input array **must be sorted** |`,
        followUps: [
          'How does recursive binary search compare to the iterative version?',
          'What causes an infinite loop bug in binary search?',
          'Generate 3 practice questions on time complexity.',
        ],
      },
    ],
  },
  {
    id: 'conv-photosynthesis',
    title: 'Light vs Dark Reactions in Photosynthesis',
    subject: 'Biology',
    updatedAt: 'Yesterday',
    messages: [
      {
        id: 'm-ph-1',
        role: 'user',
        content:
          'What is the difference between the light-dependent reactions and the Calvin cycle?',
        timestamp: '04:12 PM',
      },
      {
        id: 'm-ph-2',
        role: 'assistant',
        timestamp: '04:13 PM',
        sourceNote: 'Sample response',
        content: `### Light-Dependent Reactions vs. the Calvin Cycle

Photosynthesis runs in two linked stages inside the chloroplast. Think of the first stage as **charging the energy carriers**, and the second stage as **spending them to build sugar**.

| Feature | Light-Dependent Reactions | Calvin Cycle (Light-Independent) |
| :--- | :--- | :--- |
| Location | Thylakoid membranes | Stroma |
| Needs direct light? | Yes | No (uses ATP & NADPH) |
| Main inputs | Water (H₂O), light, ADP, NADP⁺ | CO₂, ATP, NADPH |
| Main outputs | O₂, ATP, NADPH | Glucose (G3P sugars), ADP, NADP⁺ |

#### How They Connect
1. Light excites electrons in chlorophyll inside the thylakoid, splitting water and releasing oxygen.
2. That energy produces **ATP** and **NADPH**.
3. The **Calvin cycle** uses ATP and NADPH to fix carbon dioxide into three-carbon sugar molecules, which the plant uses to synthesize glucose.`,
        followUps: [
          'Why is the Calvin cycle still indirectly dependent on sunlight?',
          'Explain the role of RuBisCO in carbon fixation.',
        ],
      },
    ],
  },
  {
    id: 'conv-supply-demand',
    title: 'Price Elasticity of Demand',
    subject: 'Economics',
    updatedAt: 'Dec 28',
    messages: [
      {
        id: 'm-ec-1',
        role: 'user',
        content: 'How do I tell if demand is elastic or inelastic with a real example?',
        timestamp: '02:05 PM',
      },
      {
        id: 'm-ec-2',
        role: 'assistant',
        timestamp: '02:06 PM',
        sourceNote: 'Sample response',
        content: `### Price Elasticity of Demand (PED)

Price elasticity measures **how strongly quantity demanded reacts when price changes**:

\`\`\`text
PED = (% Change in Quantity Demanded) / (% Change in Price)
\`\`\`

- **Elastic (|PED| > 1):** Buyers are very sensitive to price. Example: **branded coffee or streaming subscriptions** — if the price jumps 15%, many customers switch to substitutes.
- **Inelastic (|PED| < 1):** Buyers keep purchasing nearly the same amount. Example: **prescription insulin or basic electricity** — few immediate substitutes exist.
- **Unit elastic (|PED| = 1):** Quantity changes by the exact same percentage as price.

**Quick exam tip:** Goods with close substitutes, higher budget share, and longer time horizons tend to be more elastic.`,
        followUps: [
          'Show a worked midpoint formula calculation.',
          'How does elasticity affect total revenue?',
        ],
      },
    ],
  },
];

export const PROMPT_STARTERS = [
  {
    title: 'Explain a concept simply',
    prompt: 'Explain recursion like I am learning it for the first time, with a Python example.',
    subject: 'Computer Science',
  },
  {
    title: 'Compare two theories',
    prompt: 'Compare mitosis and meiosis in a structured exam revision table.',
    subject: 'Biology',
  },
  {
    title: 'Walk through a formula',
    prompt: 'Explain Newton’s second law with two step-by-step numerical examples.',
    subject: 'Physics',
  },
  {
    title: 'Debug or trace code',
    prompt: 'Explain how a Python dictionary lookup achieves O(1) average time complexity.',
    subject: 'Algorithms',
  },
];

export const SAMPLE_DOCUMENTS: StudyDocument[] = [
  {
    id: 'doc-dsa',
    name: 'CS201_Trees_and_Graphs_Notes.pdf',
    subject: 'Computer Science',
    pages: 24,
    sizeLabel: '1.8 MB',
    uploadedAt: 'Dec 28, 2026',
    summary:
      'Lecture notes covering binary search trees, balanced AVL rotations, breadth-first search (BFS), depth-first search (DFS), and Dijkstra shortest path analysis.',
    sampleQuestions: [
      'What is the difference between BFS and DFS?',
      'When does a Binary Search Tree degrade to O(n)?',
      'Does Dijkstra handle negative edge weights?',
    ],
    snippets: [
      {
        page: 6,
        section: '2.3 BST Performance',
        content:
          'A binary search tree supports search, insertion, and deletion in O(h) time, where h is the height of the tree. When elements are inserted in already sorted order without rebalancing, the tree becomes skewed and h equals n, degrading operations to O(n).',
        keywords: ['bst', 'binary search tree', 'degrade', 'o(n)', 'skewed', 'height', 'sorted'],
      },
      {
        page: 14,
        section: '4.1 Graph Traversals',
        content:
          'Breadth-First Search (BFS) uses a FIFO queue and explores vertices layer by layer, making it ideal for shortest paths in unweighted graphs. Depth-First Search (DFS) uses a stack or recursion to follow each branch as deeply as possible before backtracking.',
        keywords: ['bfs', 'dfs', 'queue', 'stack', 'difference', 'traversal', 'unweighted'],
      },
      {
        page: 19,
        section: '5.2 Dijkstra Constraints',
        content:
          'Dijkstra’s greedy algorithm requires all edge weights to be non-negative. Once a vertex is popped with the minimum tentative distance, the algorithm assumes no future path can lower it—an assumption that breaks when negative edges exist. Use Bellman-Ford instead.',
        keywords: ['dijkstra', 'negative', 'weight', 'bellman', 'shortest'],
      },
    ],
  },
  {
    id: 'doc-econ',
    name: 'ECON104_Macro_Monetary_Policy.pdf',
    subject: 'Economics',
    pages: 18,
    sizeLabel: '1.2 MB',
    uploadedAt: 'Dec 26, 2026',
    summary:
      'Course handout detailing central bank instruments, open market operations, inflation targeting, reserve requirements, and the liquidity trap.',
    sampleQuestions: [
      'How do open market operations affect interest rates?',
      'What is a liquidity trap?',
    ],
    snippets: [
      {
        page: 5,
        section: '1.4 Open Market Operations',
        content:
          'When a central bank purchases government bonds from commercial banks, it injects reserves into the banking system. Higher reserve supply pushes the short-term interbank interest rate downward, lowering borrowing costs for firms and households.',
        keywords: ['open market', 'bond', 'interest rate', 'central bank', 'reserves'],
      },
      {
        page: 13,
        section: '3.2 The Liquidity Trap',
        content:
          'A liquidity trap occurs when nominal interest rates are near zero and households prefer holding cash over bonds. In this regime, conventional expansionary monetary policy becomes largely ineffective at stimulating aggregate demand.',
        keywords: ['liquidity trap', 'zero', 'cash', 'monetary policy'],
      },
    ],
  },
];

export const SAMPLE_QUIZ_BANK: Record<string, QuizSet> = {
  'Computer Science': {
    id: 'quiz-cs',
    topic: 'Algorithms & Data Structures',
    subject: 'Computer Science',
    difficulty: 'Medium',
    questions: [
      {
        id: 'q-cs-1',
        question: 'Which precondition must hold before applying standard binary search to an array?',
        options: [
          'The array must contain only positive numbers',
          'The array must be sorted in ascending or descending order',
          'The array length must be a power of two',
          'The array must have no duplicate elements',
        ],
        correctIndex: 1,
        explanation:
          'Binary search discards half of the search space using ordering comparisons, so the input must be sorted.',
      },
      {
        id: 'q-cs-2',
        question: 'Which data structure guarantees FIFO (First-In, First-Out) ordering and powers BFS?',
        options: ['Stack', 'Priority Heap', 'Queue', 'Hash Table'],
        correctIndex: 2,
        explanation:
          'A queue removes elements in the exact order they were inserted, letting BFS visit nodes level by level.',
      },
      {
        id: 'q-cs-3',
        question: 'What is the average time complexity of searching for a key in a well-sized hash map?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        correctIndex: 0,
        explanation:
          'A good hash function distributes keys uniformly across buckets, enabling constant-time O(1) average lookups.',
      },
      {
        id: 'q-cs-4',
        question: 'Which sorting algorithm guarantees O(n log n) time even in the worst case?',
        options: ['Quick Sort (last-element pivot)', 'Insertion Sort', 'Merge Sort', 'Bubble Sort'],
        correctIndex: 2,
        explanation:
          'Merge Sort always splits the array into two equal halves and merges them linearly, keeping worst-case runtime at O(n log n).',
      },
      {
        id: 'q-cs-5',
        question: 'When does a standard un-balanced Binary Search Tree degrade to O(n) lookup time?',
        options: [
          'When keys are inserted in random order',
          'When keys are inserted in strictly sorted order',
          'When the tree has fewer than 10 nodes',
          'When duplicate keys are ignored',
        ],
        correctIndex: 1,
        explanation:
          'Inserting strictly sorted keys creates a single skewed chain of height n, reducing search to a linear scan.',
      },
    ],
  },
  Biology: {
    id: 'quiz-bio',
    topic: 'Cell Biology & Genetics',
    subject: 'Biology',
    difficulty: 'Easy',
    questions: [
      {
        id: 'q-bio-1',
        question: 'Where do the light-dependent reactions of photosynthesis take place?',
        options: ['Stroma', 'Mitochondrial matrix', 'Thylakoid membranes', 'Nucleolus'],
        correctIndex: 2,
        explanation:
          'Chlorophyll and photosystems sit inside the thylakoid membranes, where light energy drives ATP and NADPH formation.',
      },
      {
        id: 'q-bio-2',
        question: 'Which organelle is primarily responsible for producing most cellular ATP via oxidative phosphorylation?',
        options: ['Golgi apparatus', 'Mitochondrion', 'Ribosome', 'Lysosome'],
        correctIndex: 1,
        explanation:
          'Mitochondria house the citric acid cycle and electron transport chain, generating the bulk of eukaryotic ATP.',
      },
      {
        id: 'q-bio-3',
        question: 'During mitosis, sister chromatids separate and move toward opposite poles in which phase?',
        options: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'],
        correctIndex: 2,
        explanation:
          'During anaphase, spindle fibers shorten and pull sister chromatids apart to opposite ends of the cell.',
      },
      {
        id: 'q-bio-4',
        question: 'In DNA base pairing, adenine (A) normally forms hydrogen bonds with which base?',
        options: ['Cytosine (C)', 'Guanine (G)', 'Thymine (T)', 'Uracil (U)'],
        correctIndex: 2,
        explanation:
          'In double-stranded DNA, A pairs with T via two hydrogen bonds, while G pairs with C via three.',
      },
    ],
  },
  Economics: {
    id: 'quiz-econ',
    topic: 'Microeconomics & Markets',
    subject: 'Economics',
    difficulty: 'Medium',
    questions: [
      {
        id: 'q-ec-1',
        question: 'If a 10% price increase causes quantity demanded to fall by 25%, demand is classified as:',
        options: ['Perfectly inelastic', 'Inelastic', 'Unit elastic', 'Elastic'],
        correctIndex: 3,
        explanation:
          'The magnitude of price elasticity is 25% / 10% = 2.5, which is greater than 1, indicating elastic demand.',
      },
      {
        id: 'q-ec-2',
        question: 'What does a central bank do during an expansionary open market operation?',
        options: [
          'Raises corporate income taxes',
          'Buys government bonds from banks',
          'Increases the reserve requirement sharply',
          'Bans commercial mortgage lending',
        ],
        correctIndex: 1,
        explanation:
          'Buying government securities injects liquidity into the banking system and lowers short-term interest rates.',
      },
      {
        id: 'q-ec-3',
        question: 'The value of the next best alternative given up when making a choice is called:',
        options: ['Sunk cost', 'Marginal utility', 'Opportunity cost', 'Fixed cost'],
        correctIndex: 2,
        explanation:
          'Opportunity cost captures the forgone benefit of the highest-valued alternative not selected.',
      },
    ],
  },
};

export function generateSampleNotes(topic: string, subject: string): StructuredNote {
  const cleanTopic = topic.trim() || 'Operating System Scheduling';
  return {
    topic: cleanTopic,
    subject,
    generatedAt: 'Just now',
    introduction: `${cleanTopic} is a foundational concept in ${subject} that explains how structured rules and trade-offs organize complex systems into predictable, testable outcomes. Understanding the core definitions and edge cases prepares you for both analytical exams and practical problem solving.`,
    definitions: [
      {
        term: cleanTopic,
        definition: `The primary mechanism or framework in ${subject} used to model, evaluate, or optimize how inputs translate into measurable results.`,
      },
      {
        term: 'Trade-off / Constraint',
        definition:
          'A competing objective (such as speed vs. memory, or efficiency vs. equity) that prevents optimizing every factor simultaneously.',
      },
      {
        term: 'Boundary Condition',
        definition:
          'An extreme or minimal input scenario where standard assumptions are tested and simplified approximations can fail.',
      },
    ],
    coreConcepts: [
      {
        title: 'Foundational Principle',
        summary: `Break ${cleanTopic} down into its inputs, transformation rules, and resulting output state before memorizing formulas.`,
      },
      {
        title: 'Performance & Behavior',
        summary:
          'Compare average-case expectations against worst-case scenarios to identify bottlenecks or instability early.',
      },
      {
        title: 'Practical Selection Criteria',
        summary:
          'Identify the exact real-world conditions that make this approach preferable to common alternatives.',
      },
    ],
    keyPoints: [
      `Always verify the assumptions required before applying ${cleanTopic} in an exam question.`,
      'Pair every qualitative definition with a brief quantitative example or diagram.',
      'Highlight common misconceptions to avoid losing partial credit on short-answer questions.',
      'Connect this topic back to earlier chapters to strengthen long-term recall.',
    ],
    realWorldExamples: [
      `In industry practice, teams apply ${cleanTopic} to reduce waste, improve reliability, and standardize decision making across large workloads.`,
      'Small everyday systems often demonstrate the same principle on a manageable scale—ideal for explaining concepts verbally in an interview or viva.',
    ],
    prosAndCons: {
      advantages: [
        'Provides a structured, repeatable mental model for problem solving',
        'Scales predictably when underlying assumptions hold',
        'Clear to evaluate using standard benchmarks and rubrics',
      ],
      disadvantages: [
        'Can degrade or produce misleading outcomes outside its assumptions',
        'Requires careful tuning of parameters or boundary conditions',
        'May add upfront complexity compared with naive heuristics',
      ],
    },
    conclusion: `Mastering ${cleanTopic} means moving beyond memorizing terminology to explaining why each step works, where it breaks down, and how it compares with alternative approaches in ${subject}.`,
    examQuestions: [
      `Define ${cleanTopic} in your own words and list its two most important assumptions.`,
      `Describe one scenario where ${cleanTopic} performs well and one edge case where it struggles.`,
      `Compare ${cleanTopic} with a closely related method in ${subject} using at least three criteria.`,
    ],
  };
}

export const INITIAL_STUDY_TASKS: StudyTask[] = [
  {
    id: 'task-1',
    subject: 'Computer Science',
    topic: 'Review AVL tree rotations & height proofs',
    examDate: '2027-01-14',
    durationMinutes: 60,
    priority: 'High',
    scheduledDay: 'Today',
    scheduledSlot: '04:00 PM',
    completed: false,
  },
  {
    id: 'task-2',
    subject: 'Economics',
    topic: 'Practice 10 price elasticity numerical problems',
    examDate: '2027-01-18',
    durationMinutes: 45,
    priority: 'Medium',
    scheduledDay: 'Today',
    scheduledSlot: '06:30 PM',
    completed: true,
  },
  {
    id: 'task-3',
    subject: 'Biology',
    topic: 'Compare light reactions and Calvin cycle diagram',
    examDate: '2027-01-21',
    durationMinutes: 40,
    priority: 'Medium',
    scheduledDay: 'Tomorrow',
    scheduledSlot: '10:00 AM',
    completed: false,
  },
  {
    id: 'task-4',
    subject: 'Mathematics',
    topic: 'Solve eigenvalues & eigenvectors worksheet',
    examDate: '2027-01-16',
    durationMinutes: 75,
    priority: 'High',
    scheduledDay: 'Tomorrow',
    scheduledSlot: '02:00 PM',
    completed: false,
  },
];

export function buildSampleReply(userPrompt: string): {
  content: string;
  followUps: string[];
} {
  const lower = userPrompt.toLowerCase();

  if (lower.includes('recursion')) {
    return {
      content: `### Understanding Recursion

Recursion is a problem-solving technique where a function **calls itself** on a smaller version of the same problem until it reaches a simple stopping point called the **base case**.

#### The Two Essential Parts
1. **Base case:** Stops the recursion so the function does not run forever.
2. **Recursive step:** Moves the input closer to the base case.

#### Python Example: Factorial (\`n!\`)

\`\`\`python
def factorial(n: int) -> int:
    # Base case: stop at 0 or 1
    if n <= 1:
        return 1
    # Recursive step: reduce n by 1
    return n * factorial(n - 1)

print(factorial(4))  # 4 * 3 * 2 * 1 = 24
\`\`\`

#### Call Stack Trace
- \`factorial(4)\` waits for \`factorial(3)\`
- \`factorial(3)\` waits for \`factorial(2)\`
- \`factorial(2)\` waits for \`factorial(1)\` → returns \`1\`
- Results multiply back upward: \`2 → 6 → 24\``,
      followUps: [
        'What is a stack overflow error in recursion?',
        'Convert factorial from recursion to a for-loop.',
      ],
    };
  }

  if (lower.includes('mitosis') || lower.includes('meiosis')) {
    return {
      content: `### Mitosis vs. Meiosis — Exam Revision Table

Both processes divide a eukaryotic cell, but they serve different biological purposes.

| Feature | Mitosis | Meiosis |
| :--- | :--- | :--- |
| Purpose | Growth, repair, tissue replacement | Producing gametes (sperm / eggs) |
| Number of divisions | 1 | 2 (Meiosis I & II) |
| Daughter cells produced | 2 identical cells | 4 genetically unique cells |
| Chromosome number | Diploid (\`2n\`) — unchanged | Haploid (\`n\`) — halved |
| Crossing over? | No | Yes (Prophase I) |

**Memory cue:** **Mi**tosis makes **i**dentical body cells; **Me**iosis makes gametes for **me**eting during fertilization.`,
      followUps: [
        'Explain why crossing over increases genetic variation.',
        'Quiz me on the stages of mitosis.',
      ],
    };
  }

  if (lower.includes('newton') || lower.includes('force')) {
    return {
      content: `### Newton’s Second Law of Motion

Newton’s second law connects the **net force** acting on an object to its **mass** and **acceleration**:

\`\`\`text
F_net = m × a
\`\`\`

Where \`F_net\` is measured in Newtons (N), \`m\` in kilograms (kg), and \`a\` in m/s².

#### Example 1: Finding Force
A **4 kg** textbook box accelerates at **2.5 m/s²**.
- \`F = 4 × 2.5 = 10 N\`

#### Example 2: Finding Acceleration
A **50 N** net push acts on a **20 kg** cart.
- \`a = F / m = 50 / 20 = 2.5 m/s²\`

**Common mistake:** Always use the **net** force (applied force minus friction), not just a single pushing force.`,
      followUps: [
        'Include friction in a harder numerical example.',
        'How does mass differ from weight?',
      ],
    };
  }

  if (lower.includes('dictionary') || lower.includes('hash')) {
    return {
      content: `### Why Python Dictionary Lookups Are O(1) Average

A Python \`dict\` is implemented as a **hash table**. Rather than scanning keys from start to finish, Python calculates a numeric address directly from the key:

1. Compute \`hash(key)\` to turn the key into an integer.
2. Map that integer to an index in an internal array (bucket table).
3. Jump straight to that slot in memory and verify equality.

\`\`\`python
grades = {"Maya": 94, "Liam": 88, "Noah": 91}

# Direct hash lookup — does not scan the whole dictionary
score = grades["Maya"]
print(score)  # 94
\`\`\`

Because the lookup jumps directly to the bucket index, the time stays **roughly constant** whether the dictionary stores 10 entries or 100,000 entries.`,
      followUps: [
        'What happens during a hash collision?',
        'Why must dictionary keys be immutable?',
      ],
    };
  }

  return {
    content: `### Concept Breakdown: ${userPrompt.slice(0, 56)}${userPrompt.length > 56 ? '...' : ''}

Here is a structured offline study summary while live AI tutoring reconnects:

1. **Core Idea:** Start by identifying the exact definition and the problem this topic aims to solve.
2. **Simple Analogy:** Translate abstract terminology into a concrete everyday example you can recall quickly during revision.
3. **Exam Application:** Write down the key rule, formula, or comparison table, then test yourself with one short numerical or conceptual problem.

\`\`\`text
Quick study loop:
Read concept → Explain in 2 sentences → Solve 1 example → Check gaps
\`\`\`

Try asking about **binary search**, **recursion**, **mitosis vs. meiosis**, **Newton's second law**, or **Python dictionaries** to inspect richer sample explanations.`,
    followUps: [
      'Explain recursion with a Python example.',
      'Compare mitosis and meiosis in a table.',
      'Give me a 3-point revision checklist.',
    ],
  };
}
