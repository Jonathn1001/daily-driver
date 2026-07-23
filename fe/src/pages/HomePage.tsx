import { Link } from "react-router-dom";
import ReviewCard from "../components/ReviewCard";
import FeedControls from "../components/FeedControls";
import { useFeed } from "../hooks/useFeed";
import {
  MainSidebar,
  CategoryInfoSidebar,
} from "../components/layout/AppLayout";

export default function HomePage() {
  const {
    categories,
    reviews,
    categoryId,
    setCategoryId,
    sort,
    setSort,
    loading,
    error,
  } = useFeed();

  return (
    <div className="min-h-screen bg-gray-900 text-white flex justify-center">
      <div className="flex w-full max-w-screen-2xl">
        <MainSidebar />
        <main className="flex-1 max-w-2xl mx-auto p-4">
          <FeedControls
            categories={categories}
            selectedCategoryId={categoryId}
            onCategoryChange={setCategoryId}
            sort={sort}
            onSortChange={setSort}
          />
          {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
          {loading ? (
            <p className="text-gray-400 text-sm">Loading...</p>
          ) : (
            <div className="space-y-4">
              {reviews.length === 0 && (
                <p className="text-gray-500 text-sm">No reviews yet.</p>
              )}
              {reviews.map((review) => (
                <Link key={review.id} to={`/review/${review.id}`} className="block">
                  <ReviewCard review={review} />
                </Link>
              ))}
            </div>
          )}
        </main>
        <CategoryInfoSidebar />
      </div>
    </div>
  );
}
