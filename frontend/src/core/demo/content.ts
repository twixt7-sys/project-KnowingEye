/**
 * Hand-written exam content for the demo: realistic questions across the
 * question types the app supports. Everything here is sample material.
 */

export type QuestionDef =
  | {
      t: "mc";
      q: string;
      o: string[];
      a: number;
      p?: number;
      sec?: number;
      att?: "pattern" | "chart";
    }
  | { t: "tf"; q: string; a: boolean; p?: number; sec?: number }
  | { t: "sa"; q: string; a: string; alt?: string[]; p?: number; sec?: number }
  | { t: "es"; q: string; a: string; p?: number; sec?: number };

export interface ExamContent {
  sections?: { title: string; instructions?: string }[];
  questions: QuestionDef[];
}

export const dataStructures: ExamContent = {
  sections: [
    { title: "Fundamentals", instructions: "Core concepts. Choose the single best answer." },
    { title: "Applied", instructions: "Pick the structure or algorithm that fits the situation." },
  ],
  questions: [
    {
      t: "mc",
      q: "Which data structure offers O(1) average-time lookup by key?",
      o: ["Hash table", "Binary search tree", "Linked list", "Sorted array"],
      a: 0,
      p: 2,
      sec: 0,
    },
    { t: "tf", q: "A stack follows a first-in, first-out (FIFO) order.", a: false, p: 1, sec: 0 },
    {
      t: "mc",
      q: "What is the worst-case time complexity of binary search on a sorted array of n elements?",
      o: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
      a: 1,
      p: 2,
      sec: 0,
    },
    {
      t: "mc",
      q: "Which traversal of a binary search tree visits the nodes in ascending order?",
      o: ["Pre-order", "In-order", "Post-order", "Level-order"],
      a: 1,
      p: 2,
      sec: 0,
    },
    {
      t: "sa",
      q: "What do we call a function that calls itself?",
      a: "recursion",
      alt: ["recursive function", "a recursive function", "recursive"],
      p: 2,
      sec: 0,
    },
    {
      t: "tf",
      q: "Inserting a node at the head of a singly linked list takes O(1) time.",
      a: true,
      p: 1,
      sec: 0,
    },
    {
      t: "mc",
      q: "Which structure is best suited to keep the history for an editor's undo feature?",
      o: ["Queue", "Stack", "Heap", "Graph"],
      a: 1,
      p: 2,
      sec: 1,
    },
    {
      t: "sa",
      q: "Name the sorting algorithm with O(n log n) average complexity that partitions the array around a pivot.",
      a: "quicksort",
      alt: ["quick sort"],
      p: 2,
      sec: 1,
    },
    {
      t: "mc",
      q: "In a min-heap, where is the smallest element always found?",
      o: ["At the root", "At the left-most leaf", "At the right-most leaf", "At the middle level"],
      a: 0,
      p: 2,
      sec: 1,
    },
    {
      t: "tf",
      q: "Breadth-first search uses a queue to keep track of the nodes still to be visited.",
      a: true,
      p: 1,
      sec: 1,
    },
  ],
};

export const psychology: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "Who is regarded as the founder of psychoanalysis?",
      o: ["Sigmund Freud", "B. F. Skinner", "Carl Rogers", "Ivan Pavlov"],
      a: 0,
    },
    {
      t: "mc",
      q: "Classical conditioning was first demonstrated experimentally by which researcher?",
      o: ["John Watson", "Ivan Pavlov", "Albert Bandura", "Jean Piaget"],
      a: 1,
    },
    {
      t: "tf",
      q: "Short-term memory can hold an unlimited amount of information.",
      a: false,
    },
    {
      t: "mc",
      q: "Which brain structure is most closely tied to fear and emotional responses?",
      o: ["Cerebellum", "Amygdala", "Medulla", "Occipital lobe"],
      a: 1,
    },
    {
      t: "sa",
      q: "In Piaget's theory, which stage (roughly ages 7 to 11) is marked by logical thinking about concrete events?",
      a: "concrete operational",
      alt: ["concrete operations", "concrete operational stage"],
      p: 2,
    },
    {
      t: "tf",
      q: "Positive reinforcement works by removing an unpleasant stimulus to increase a behavior.",
      a: false,
    },
    {
      t: "mc",
      q: "Which need sits at the base of Maslow's hierarchy?",
      o: ["Safety", "Belonging", "Physiological needs", "Self-actualization"],
      a: 2,
    },
    {
      t: "mc",
      q: "According to Erikson, the first psychosocial stage of development is:",
      o: [
        "Autonomy vs. shame and doubt",
        "Trust vs. mistrust",
        "Initiative vs. guilt",
        "Identity vs. role confusion",
      ],
      a: 1,
    },
  ],
};

export const nursing: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "A patient's pulse is 72 beats per minute. How many beats occur in 15 seconds?",
      o: ["12", "18", "24", "36"],
      a: 1,
    },
    {
      t: "mc",
      q: "Which sequence lists the steps of the nursing process in the correct order?",
      o: [
        "Assessment, diagnosis, planning, implementation, evaluation",
        "Diagnosis, assessment, implementation, planning, evaluation",
        "Planning, assessment, diagnosis, evaluation, implementation",
        "Assessment, planning, diagnosis, evaluation, implementation",
      ],
      a: 0,
      p: 2,
    },
    {
      t: "tf",
      q: "Hand hygiene is the single most effective way to prevent the spread of infection.",
      a: true,
    },
    {
      t: "mc",
      q: "A normal adult body temperature taken orally is closest to:",
      o: ["34 to 35 °C", "36.5 to 37.5 °C", "38.5 to 39.5 °C", "40 to 41 °C"],
      a: 1,
    },
    {
      t: "sa",
      q: "Name the vital sign that a pulse oximeter measures.",
      a: "oxygen saturation",
      alt: ["spo2", "o2 saturation", "blood oxygen saturation", "oxygen level"],
      p: 2,
    },
    {
      t: "mc",
      q: "A medication order reads 500 mg and each tablet contains 250 mg. How many tablets should be given?",
      o: ["1", "2", "3", "4"],
      a: 1,
      p: 2,
    },
    {
      t: "mc",
      q: "Which patient should the nurse see first?",
      o: [
        "A patient with sudden chest pain and shortness of breath",
        "A patient asking for a sleeping aid",
        "A patient due for a routine dressing change",
        "A patient asking when discharge papers will be ready",
      ],
      a: 0,
      p: 2,
    },
    {
      t: "tf",
      q: "A nurse must keep a patient's information confidential even after the patient is discharged.",
      a: true,
    },
    {
      t: "mc",
      q: "Which number continues the series 2, 6, 12, 20, 30, ?",
      o: ["36", "40", "42", "44"],
      a: 2,
    },
    {
      t: "mc",
      q: "Which word is closest to the opposite of “acute” when describing an illness?",
      o: ["Sudden", "Severe", "Chronic", "Intense"],
      a: 2,
    },
    {
      t: "sa",
      q: "Convert 1.5 liters to milliliters.",
      a: "1500",
      alt: ["1,500", "1500 ml", "1500ml", "1,500 ml"],
      p: 2,
    },
    {
      t: "mc",
      q: "What is the best first response to an anxious patient who is asking many questions?",
      o: [
        "Tell them not to worry",
        "Speak calmly and acknowledge their concern",
        "Change the subject",
        "Ask a colleague to take over",
      ],
      a: 1,
    },
  ],
};

export const logicNumeracy: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "What is the next number in the sequence 3, 6, 12, 24, ?",
      o: ["30", "36", "42", "48"],
      a: 3,
    },
    {
      t: "mc",
      q: "Study the figure. Which shape comes next in the repeating pattern?",
      o: ["Circle", "Square", "Triangle", "Hexagon"],
      a: 2,
      p: 2,
      att: "pattern",
    },
    {
      t: "tf",
      q: "If all A are B, and all B are C, then all A are C.",
      a: true,
    },
    {
      t: "mc",
      q: "Evaluate 7 + 3 × 4 − 2.",
      o: ["17", "18", "22", "38"],
      a: 0,
    },
    {
      t: "sa",
      q: "What is the binary representation of the decimal number 5?",
      a: "101",
      alt: ["0101"],
      p: 2,
    },
    {
      t: "mc",
      q: "A train travels 180 km in 2.5 hours. What is its average speed?",
      o: ["60 km/h", "72 km/h", "80 km/h", "90 km/h"],
      a: 1,
    },
    {
      t: "mc",
      q: "According to the chart, which month had the highest sales?",
      o: ["January", "February", "March", "April"],
      a: 2,
      p: 2,
      att: "chart",
    },
    {
      t: "tf",
      q: "The logical expression (p AND NOT p) is always false.",
      a: true,
    },
    {
      t: "es",
      q: "Describe how you would break a large problem into smaller steps before solving it. Give one example from school or daily life.",
      a: "Looks for: naming the goal, splitting it into ordered sub-tasks, checking each step, and one concrete example.",
      p: 5,
    },
  ],
};

export const personality: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "A groupmate has not contributed to a project that is due tomorrow. What do you do first?",
      o: [
        "Do their part quietly without telling anyone",
        "Message them privately to ask how you can help them contribute",
        "Report them to the instructor right away",
        "Leave their section blank",
      ],
      a: 1,
    },
    {
      t: "mc",
      q: "You receive harsh feedback on a presentation. Your most constructive response is to:",
      o: [
        "Explain why the reviewer is wrong",
        "Ignore it and move on",
        "Ask for specific examples and decide what to change",
        "Avoid presenting again",
      ],
      a: 2,
    },
    {
      t: "mc",
      q: "When several deadlines fall in the same week, you typically:",
      o: [
        "List the tasks, rank them by urgency, and start with the earliest",
        "Wait to see which one feels most stressful",
        "Work on whatever is easiest first",
        "Ask for extensions on all of them",
      ],
      a: 0,
    },
    {
      t: "tf",
      q: "It is acceptable to share a classmate's private concerns if you believe it will help them.",
      a: false,
    },
    {
      t: "mc",
      q: "A friend seems withdrawn and has stopped attending classes. You would:",
      o: [
        "Assume they will sort it out themselves",
        "Check in with them and encourage them to talk to the guidance office",
        "Post about it to see if anyone knows what is wrong",
        "Stop inviting them to group activities",
      ],
      a: 1,
    },
    {
      t: "mc",
      q: "Which statement best describes how you handle disagreement in a team?",
      o: [
        "I insist on my idea until others give in",
        "I stay silent to keep the peace",
        "I listen to every view, then we agree on a way forward together",
        "I let the leader decide without discussion",
      ],
      a: 2,
    },
  ],
};

export const scholarship: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "Which of the following is a renewable source of energy?",
      o: ["Coal", "Solar power", "Natural gas", "Diesel"],
      a: 1,
    },
    {
      t: "mc",
      q: "",
      o: ["Option A", "Option B"],
      a: 0,
    },
    {
      t: "sa",
      q: "Give the capital city of Australia.",
      a: "",
    },
  ],
};

export const mockExam: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "Which of the following is an input device?",
      o: ["Monitor", "Keyboard", "Speaker", "Projector"],
      a: 1,
    },
    {
      t: "mc",
      q: "What does CPU stand for?",
      o: [
        "Central Processing Unit",
        "Computer Personal Unit",
        "Central Program Utility",
        "Control Processing Utility",
      ],
      a: 0,
    },
    { t: "tf", q: "RAM keeps its contents when the computer is switched off.", a: false },
    {
      t: "mc",
      q: "Which protocol is used to load web pages securely?",
      o: ["FTP", "SMTP", "HTTPS", "SSH"],
      a: 2,
    },
    {
      t: "sa",
      q: "What does the abbreviation “URL” stand for?",
      a: "uniform resource locator",
      alt: ["universal resource locator"],
      p: 2,
    },
    {
      t: "mc",
      q: "A reading comprehension passage is best understood by first:",
      o: [
        "Skipping to the questions",
        "Skimming for the main idea",
        "Memorizing each sentence",
        "Reading only the last paragraph",
      ],
      a: 1,
    },
    { t: "tf", q: "The sum of the angles in a triangle is 180 degrees.", a: true },
    {
      t: "mc",
      q: "Solve for x: 3x + 5 = 20.",
      o: ["3", "4", "5", "6"],
      a: 2,
    },
  ],
};

export const businessMath: ExamContent = {
  questions: [
    {
      t: "mc",
      q: "What is 15% of 840?",
      o: ["96", "112", "126", "134"],
      a: 2,
    },
    {
      t: "mc",
      q: "A shirt marked ₱800 is sold at a 25% discount. What is the selling price?",
      o: ["₱550", "₱600", "₱625", "₱650"],
      a: 1,
    },
    {
      t: "tf",
      q: "Simple interest is computed on the original principal only.",
      a: true,
    },
    {
      t: "mc",
      q: "Find the simple interest on ₱5,000 at 6% per year for 3 years.",
      o: ["₱600", "₱750", "₱900", "₱1,200"],
      a: 2,
      p: 2,
    },
    {
      t: "sa",
      q: "A business spends ₱120,000 and earns ₱150,000. What is the profit in pesos?",
      a: "30000",
      alt: ["30,000", "₱30,000", "php 30000", "30000 pesos"],
      p: 2,
    },
    {
      t: "mc",
      q: "If the ratio of cash sales to credit sales is 3:2 and total sales are ₱250,000, how much were cash sales?",
      o: ["₱100,000", "₱125,000", "₱150,000", "₱175,000"],
      a: 2,
      p: 2,
    },
    {
      t: "tf",
      q: "Gross profit is equal to sales minus the cost of goods sold.",
      a: true,
    },
    {
      t: "mc",
      q: "What is the average of 82, 90, 76, 88 and 94?",
      o: ["84", "86", "88", "90"],
      a: 1,
    },
  ],
};
