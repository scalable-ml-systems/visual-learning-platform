import type { Metadata } from "next";
import CurriculumReviewDashboard from "../../components/CurriculumReviewDashboard";

export const metadata: Metadata = {
  title: "Curriculum review",
  robots: { index: false, follow: false },
};

export default function ReviewPage() {
  return <CurriculumReviewDashboard />;
}
