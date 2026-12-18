import type { Metadata } from "next";
import { HistoryPage } from "../history-page";

export const metadata: Metadata = {
  title: "The original concept | Question42",
  description: "Bruce Tisler’s account of the original Question42 concept from April–May 2002.",
};

export default function OriginalConceptPage() {
  return (
    <HistoryPage
      title="The original concept"
      lead={<p><em>April–May 2002</em></p>}
      alternate={{ href: "/2002-project", label: "The 2002 project" }}
    >
      <p>Have you ever wondered what questions other people face, how they approach them, and whether their experiences might help you understand your own?</p>
      <p>Conceived by Bruce Tisler in 2002, Question42 was designed as an online exchange built around two questions:</p>
      <blockquote>
        <p><strong>What is the most important question you face today?</strong></p>
        <p><strong>How will you answer your own question?</strong></p>
      </blockquote>
      <p>A person considering a career change might share a question about how to approach their employer. Others could respond with their own experiences, offering different perspectives on a similar situation.</p>
      <p>Visitors would be able to explore an accumulating collection of questions across categories including art, business, computing, family, government, integrity, life, relationships, spirituality and trust. The original design also included a Top 42 responses section.</p>
      <p>Behind the public exchange was a proposed system for classifying questions, recording their attributes and identifying relationships between questions, answers and responses. The six interrogatives, <em>Who, What, Where, When, How and Why</em>, formed part of this original exploration.</p>
      <p>Question42 began with a curiosity about the questions people ask, the answers they consider and the relationships that emerge when their questions are brought together.</p>

      <section aria-labelledby="personal-note">
        <h2 id="personal-note">A personal note from Bruce Tisler</h2>
        <p>The similarities between Question42 and Douglas Adams&apos;s <em>The Hitchhiker&apos;s Guide to the Galaxy</em> have never escaped me. His writing was influential in my study of epistemology, opening up vast conceptual possibilities for me and millions of others. So too did the work of another Douglas, Douglas Hofstadter, through his remarkable tome, <em>Gödel, Escher, Bach: An Eternal Golden Braid</em>.</p>
        <p>Question42 has its own roots in how I perceive the six interrogatives. At the time, I was still forming my understanding of the individual functions of the five Ws and one H, particularly Why and How.</p>
        <p>This year marks 25 years of contemplating those questions.</p>
      </section>

      <section aria-labelledby="q42-today">
        <h2 id="q42-today">Question42 today</h2>
        <p>With today&apos;s technology, this original concept takes on new value. We can examine relationships between questions in ways and at a level of detail that were beyond our capabilities in 2002.</p>
        <p>Consider how a question asked by one person might give rise to an entirely different question in another. Each person brings their own circumstances, experiences and understanding to the inquiry. As these questions accumulate, relationships may emerge across subjects, cultures and individual experiences.</p>
        <p>What might we discover about the nature of inquiry itself if we could observe how thousands of questions relate to one another, how they evolve, and how one question gives rise to the next?</p>
        <p>Question42 offers an opportunity to explore these possibilities through the questions we encounter in our everyday lives.</p>
      </section>
    </HistoryPage>
  );
}
