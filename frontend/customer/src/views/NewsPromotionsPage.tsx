'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, Check, Tag, X } from 'lucide-react';
import { CustomerDialog } from '../components/ui/CustomerDialog';
import { CustomerPageFrame } from '../components/ui/CustomerPageFrame';
import { EmptyPanel, ErrorPanel } from '../components/ui/ShowroomPrimitives';
import styles from '../components/ui/CustomerJourneys.module.css';
import { fetchCmsArticles, fetchCmsPromotions, type CmsArticleItem } from '../services/apiClient';

function stripToPlainParagraphs(html: string): string[] {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|h2|h3|h4|li|blockquote|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function copyPromoCode(code: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(code);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = code;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}


const articleCategories = [
  { key: '', label: 'Tất cả' },
  { key: 'Review', label: 'Đánh giá xe' },
  { key: 'News', label: 'Tin thị trường' },
  { key: 'Guide', label: 'Hướng dẫn' },
  { key: 'Event', label: 'Sự kiện' },
];

const newsroomCover = '/duong-dua/showroom-lineup.jpg';

function ArticlePhoto({ article, className, lazy = false }: {
  article: CmsArticleItem;
  className: string;
  lazy?: boolean;
}) {
  return (
    <img
      alt=""
      src={article.coverImageUrl || newsroomCover}
      className={className}
      loading={lazy ? 'lazy' : undefined}
      onError={(event) => {
        if (event.currentTarget.getAttribute('src') !== newsroomCover) {
          event.currentTarget.src = newsroomCover;
        }
      }}
    />
  );
}

function ArticleMeta({ article }: { article: CmsArticleItem }) {
  return (
    <span className={styles.articleMeta}>
      <span>{articleCategories.find((category) => category.key === article.category)?.label ?? article.category}</span>
      {article.publishedAtUtc && (
        <time dateTime={article.publishedAtUtc}>
          {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(article.publishedAtUtc))}
        </time>
      )}
    </span>
  );
}

function NewsList({ articles, onSelect }: {
  articles: CmsArticleItem[];
  onSelect: (article: CmsArticleItem) => void;
}) {
  return (
    <ul>
      {articles.map((article) => (
        <li key={article.id}>
          <button type="button" onClick={() => onSelect(article)} className={styles.newsEntry}>
            <ArticlePhoto article={article} className={styles.thumbnail} lazy />
            <span>
              <ArticleMeta article={article} />
              <strong className={styles.entryTitle}>{article.title}</strong>
              <span className={styles.entrySummary}>{article.summary}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function NewsPromotionsPage() {
  const [tab, setTab] = useState<'articles' | 'promotions'>('articles');
  const [category, setCategory] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<CmsArticleItem | null>(null);
  const [copiedPromoId, setCopiedPromoId] = useState<string | null>(null);
  const articlesTabRef = useRef<HTMLButtonElement>(null);
  const promotionsTabRef = useRef<HTMLButtonElement>(null);
  const storyHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!copiedPromoId) return;
    const timeout = window.setTimeout(() => setCopiedPromoId(null), 1800);
    return () => window.clearTimeout(timeout);
  }, [copiedPromoId]);

  useEffect(() => {
    if (!selectedArticle) return;
    storyHeadingRef.current?.closest('dialog')?.scrollTo(0, 0);
    storyHeadingRef.current?.focus({ preventScroll: true });
  }, [selectedArticle]);

  const articlesQ = useQuery({
    queryKey: ['cms', 'articles', category],
    queryFn: () => fetchCmsArticles(category || undefined),
    placeholderData: keepPreviousData,
  });

  const promosQ = useQuery({
    queryKey: ['cms', 'promotions'],
    queryFn: () => fetchCmsPromotions(),
  });

  const articles = articlesQ.data ?? [];
  const lead = articles.find((article) => article.isFeatured) ?? articles[0];
  const latest = articles.filter((article) => article.id !== lead?.id);
  const related = articles.filter((article) => article.id !== selectedArticle?.id).slice(0, 3);

  return (
    <CustomerPageFrame
      title="Tin tức & Ưu đãi"
      description="Bài viết, sự kiện và ưu đãi từ showroom AUTO360."
      actions={(
        <div
          role="tablist"
          aria-label="Tin tức và ưu đãi"
          className={styles.actions}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 'articles' : event.key === 'End' ? 'promotions'
              : tab === 'articles' ? 'promotions' : 'articles';
            setTab(next);
            (next === 'articles' ? articlesTabRef : promotionsTabRef).current?.focus();
          }}
        >
          <button ref={articlesTabRef} id="news-articles-tab" role="tab" type="button" className={styles.button}
            aria-selected={tab === 'articles'} aria-controls="news-content"
            tabIndex={tab === 'articles' ? 0 : -1} onClick={() => setTab('articles')}>
            Tin tức
          </button>
          <button ref={promotionsTabRef} id="news-promotions-tab" role="tab" type="button" className={styles.button}
            aria-selected={tab === 'promotions'} aria-controls="news-content"
            tabIndex={tab === 'promotions' ? 0 : -1} onClick={() => setTab('promotions')}>
            Ưu đãi
          </button>
        </div>
      )}
    >
      <div id="news-content" role="tabpanel" aria-labelledby={`news-${tab}-tab`} tabIndex={0}>
        {tab === 'articles' ? (
          <>
            <div role="group" aria-label="Lọc chuyên mục bài viết" className={`${styles.actions} mb-4`}>
              {articleCategories.map((item) => (
                <button key={item.key} type="button" onClick={() => setCategory(item.key)}
                  aria-pressed={category === item.key} className={styles.button}>
                  {item.label}
                </button>
              ))}
            </div>
            {articlesQ.isError ? (
              <ErrorPanel title="Không tải được danh sách bài viết" onRetry={() => void articlesQ.refetch()}
                retrying={articlesQ.isFetching} />
            ) : articlesQ.isLoading ? (
              <p role="status" className={styles.status}>Đang tải tin tức…</p>
            ) : lead ? (
              <div className={styles.newsLayout} aria-busy={articlesQ.isPlaceholderData}>
                <article className={styles.leadArticle}>
                  <ArticlePhoto key={lead.id} article={lead} className={styles.leadImage} />
                  <div className="mt-3 space-y-1">
                    <ArticleMeta article={lead} />
                    <h2>{lead.title}</h2>
                    <p>{lead.summary}</p>
                  </div>
                  <button type="button" className={`${styles.textLink} mt-2 inline-flex items-center gap-1`}
                    aria-label={`Đọc bài ${lead.title}`} onClick={() => setSelectedArticle(lead)}>
                    Đọc bài <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </article>
                {latest.length > 0 && (
                  <section className={styles.latest} aria-labelledby="latest-news-title">
                    <h2 id="latest-news-title">Tin mới</h2>
                    <NewsList articles={latest} onSelect={setSelectedArticle} />
                  </section>
                )}
              </div>
            ) : (
              <EmptyPanel title="Chưa có bài viết trong chuyên mục này" action={category && (
                <button type="button" onClick={() => setCategory('')} className={styles.button}>Xem tất cả bài viết</button>
              )} />
            )}
          </>
        ) : promosQ.isError ? (
          <ErrorPanel title="Không tải được danh sách ưu đãi" onRetry={() => void promosQ.refetch()} retrying={promosQ.isFetching} />
        ) : promosQ.isLoading ? (
          <p role="status" className={styles.status}>Đang tải ưu đãi…</p>
        ) : !promosQ.data?.length ? (
          <EmptyPanel title="Hiện chưa có chương trình ưu đãi đang mở" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {promosQ.data.map((promo) => {
              const copied = promo.id === copiedPromoId;
              return (
                <article key={promo.id} className={`${styles.record} flex flex-col justify-between gap-4`}>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button type="button" className={styles.button} onClick={() => {
                        void copyPromoCode(promo.code).then((ok) => {
                          if (ok) setCopiedPromoId(promo.id);
                        });
                      }} aria-label={`Sao chép mã ưu đãi ${promo.code}`}>
                        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Tag className="h-4 w-4" aria-hidden="true" />}
                        {copied ? 'Đã sao chép' : promo.code}
                      </button>
                      <span role="status" className="sr-only">{copied && `Đã sao chép mã ${promo.code}`}</span>
                      <strong className={styles.textLink}>{promo.discountLabel}</strong>
                    </div>
                    <h2 className="mt-3 font-bold">{promo.title}</h2>
                    <p className="mt-2 text-sm text-[#c6c6c8]">{promo.summary}</p>
                    {promo.termsHtml && (
                      <div className="mt-3 space-y-1 border-l border-[#3b3c3f] pl-3 text-sm text-[#c6c6c8]">
                        {stripToPlainParagraphs(promo.termsHtml).map((line, index) => <p key={index}>{line}</p>)}
                      </div>
                    )}
                  </div>
                  <div className={styles.formFoot}>
                    <time className="inline-flex items-center gap-1.5 text-sm text-[#c6c6c8]" dateTime={promo.endsAtUtc}>
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Đến {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(promo.endsAtUtc))}
                    </time>
                    <Link href={promo.applicableBrandSlug ? `/cars?brand=${encodeURIComponent(promo.applicableBrandSlug)}` : '/test-drive'}
                      className={styles.textLink}>Áp dụng ngay</Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {selectedArticle && (
        <CustomerDialog titleId="news-story-title" onDismiss={() => setSelectedArticle(null)} size="wide">
          <div className={styles.modalSurface}>
            <div className={styles.modalHeading}>
              <p>Tin tức AUTO360</p>
              <button type="button" onClick={() => setSelectedArticle(null)} aria-label="Đóng bài viết" className={styles.close}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className={styles.storyLayout}>
              <article>
                <ArticleMeta article={selectedArticle} />
                <h2 ref={storyHeadingRef} id="news-story-title" tabIndex={-1}>{selectedArticle.title}</h2>
                <p>{selectedArticle.summary}</p>
                <ArticlePhoto key={selectedArticle.id} article={selectedArticle} className={styles.storyImage} />
                <div className={styles.storyProse}>
                  {stripToPlainParagraphs(selectedArticle.contentHtml).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                </div>
                <p className="mt-4">{selectedArticle.authorName}</p>
              </article>
              {related.length > 0 && (
                <aside className={styles.latest}>
                  <h3>Tin khác</h3>
                  <NewsList articles={related} onSelect={setSelectedArticle} />
                </aside>
              )}
            </div>
          </div>
        </CustomerDialog>
      )}
    </CustomerPageFrame>
  );
}
