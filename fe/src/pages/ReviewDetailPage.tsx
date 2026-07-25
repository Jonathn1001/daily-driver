import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import api from "../lib/api";
import type { ApiReview, ApiComment } from "../lib/types";
import ReviewCard from "../components/ReviewCard";
import CommentCard from "../components/CommentCard";
import CommentForm from "../components/CommentForm";
import {
  MainSidebar,
  CategoryInfoSidebar,
} from "../components/layout/AppLayout";

export default function ReviewDetailPage() {
  const { reviewId } = useParams();
  const { isLoggedIn } = useAuth();

  const [review, setReview] = useState<ApiReview | null>(null);
  const [comments, setComments] = useState<ApiComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!reviewId) return;
    setLoading(true);
    Promise.all([
      api.get<{ data: ApiReview }>(`/reviews/${reviewId}`),
      api.get<{ data: ApiComment[] }>(`/reviews/${reviewId}/comments`),
    ])
      .then(([r, c]) => {
        setReview(r.data.data);
        setComments(c.data.data);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [reviewId]);

  const postComment = async (content: string, parentId?: number) => {
    const res = await api.post<{ data: ApiComment }>(
      `/reviews/${reviewId}/comments`,
      { content, parentId },
    );
    return res.data.data;
  };

  const handleAddComment = async (content: string) => {
    const created = await postComment(content);
    setComments((prev) => [...prev, { ...created, replies: [] }]);
    setReview((r) => (r ? { ...r, commentsCount: r.commentsCount + 1 } : r));
  };

  const handleAddReply = async (content: string, rootCommentId: number) => {
    const created = await postComment(content, rootCommentId);
    setComments((prev) =>
      prev.map((c) =>
        c.id === rootCommentId
          ? { ...c, replies: [...(c.replies ?? []), created] }
          : c,
      ),
    );
    setReview((r) => (r ? { ...r, commentsCount: r.commentsCount + 1 } : r));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex justify-center items-center">
        <p>Loading...</p>
      </div>
    );
  }

  if (notFound || !review) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex justify-center items-center">
        <p>Review not found!</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white flex justify-center">
      <div className="flex w-full max-w-screen-2xl">
        <MainSidebar />
        <main className="flex-1 max-w-2xl mx-auto p-4">
          <ReviewCard review={review} />

          <div className="mt-4 border-t border-gray-700 pt-4">
            <h3 className="font-bold text-lg text-white mb-2">
              {review.commentsCount} Bình luận
            </h3>
            {isLoggedIn ? (
              <CommentForm
                onSubmit={handleAddComment}
                submitLabel="Bình luận"
                placeholder="Viết bình luận của bạn..."
              />
            ) : (
              <div className="text-center bg-gray-800 p-4 rounded-md text-gray-400">
                <Link
                  to="/login"
                  className="font-bold text-indigo-400 hover:underline"
                >
                  Đăng nhập
                </Link>{" "}
                để tham gia thảo luận.
              </div>
            )}
          </div>

          <div className="mt-6 space-y-5">
            {comments.map((comment) => (
              <CommentCard
                key={comment.id}
                comment={comment}
                ownerId={review.user.id}
                onAddReply={handleAddReply}
                rootCommentId={comment.id}
              />
            ))}
          </div>
        </main>
        <CategoryInfoSidebar />
      </div>
    </div>
  );
}
