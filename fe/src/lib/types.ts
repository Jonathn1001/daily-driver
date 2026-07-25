export interface ApiUser {
  id: number;
  username: string;
  nickname: string;
  avatar: string;
}

export interface ApiCategory {
  id: number;
  name: string;
  slug: string;
}

export interface ApiReview {
  id: number;
  title: string;
  content: string;
  rating: number;
  upvotes: number;
  commentsCount: number;
  productName: string;
  imageUrl?: string;
  purchaseDate: string;
  vendor: string;
  price?: string;
  failureDate?: string;
  failureDetails?: string;
  createdAt: string;
  user: ApiUser;
  category: ApiCategory;
}

export interface ApiComment {
  id: number;
  content: string;
  likes: number;
  createdAt: string;
  user: ApiUser;
  replies?: ApiComment[];
}
