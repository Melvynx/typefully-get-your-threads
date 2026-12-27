import { writeFile, mkdir } from "fs/promises";
import { join } from "path";

type TypefullyTweet = {
  id: number;
  last_edited: string;
  preview: string;
  status: number;
  tags: null | string[]; // Ajustez si nécessaire
  errors: Record<string, unknown>; // Ajustez si nécessaire
  error_msg: null | string;
  scheduled_date: string;
  num_tweets: number;
  published_on: string;
  pinned: boolean;
  reply_to_status_url: null | string;
  twitter_post_enabled: boolean;
  twitter_status: number;
  linkedin_post_enabled: boolean;
  linkedin_post_id: number;
  linkedin_auto_sync_draft_content: boolean;
  typefully_post_enabled: boolean;
  is_publicly_shared: boolean;
  prompt: null | string;
  ai_prompt: null | string;
  draft_title: null | string;
};

type TweetGetter = {
  tweet_id: string;
  created_at: string;
  text: string;
  url: string;
  retweet_count: number;
  reply_count: number;
  like_count: number;
  quote_count: number;
  impression_count: number;
  user_profile_clicks: number;
  bookmark_count: number;
  url_link_clicks: number | null;
  total_engagements: number;
  engagement_rate: number;
  is_thread_head: boolean;
  is_thread_part: boolean;
  is_note_tweet: boolean;
  conversation_length: number | null;
  entities: {
    urls: {
      end: number;
      url: string;
      start: number;
      media_key: string;
      display_url: string;
      expanded_url: string;
    }[];
  };
};

type TypefullyResponse = {
  count: number;
  next: string;
  previous: string;
  results: TypefullyTweet[];
};

const SessionId =
  process.env.TYPEFULLY_SESSION;
//

const getThreaadsUrl = (page: number) =>
  `https://api.typefully.com/threads/?status=1&page=${page}&Session=${SessionId}`;

const getTweetUrl = (id: number) =>
  `https://api.typefully.com/tweets/${id}/?Session=${SessionId}`;

const getThreadUrl = (id: number) =>
  `https://api.typefully.com/threads/${id}/?Session=${SessionId}`;

const getTweetAt = (page: number): Promise<TypefullyResponse> => {
  return fetch(getThreaadsUrl(page)).then((res) => res.json());
};

const threads = [] as TypefullyTweet[];
const all = [] as TypefullyTweet[];

const savePath = join(process.cwd(), "save");

const save = async () => {
  await mkdir(savePath, { recursive: true });
  
  await writeFile(
    join(savePath, "threads.json"),
    JSON.stringify(threads, null, 2)
  );
  await writeFile(
    join(savePath, "all.json"),
    JSON.stringify(all, null, 2)
  );

  const tweetsPromises = threads.map(async (t) => {
    console.log({ t });

    const threadData = (await fetch(getThreadUrl(t.id)).then((res) =>
      res.json()
    )) as any;
    const tweetUrl = threadData.thread_head_twitter_url;
    const tweetId = tweetUrl.split("/").pop();
    const tweetData = (await fetch(getTweetUrl(tweetId)).then((res) =>
      res.json()
    )) as TweetGetter;

    return {
      id: t.id,
      text: threadData.text,
      url: `https://typefully.com/?a=43394&d=${t.id}`,
      num_tweets: t.num_tweets,
      rt: tweetData.retweet_count,
      likes: tweetData.like_count,
      responses: tweetData.reply_count,
    };
  });

  const results = await Promise.all(tweetsPromises);

  await writeFile(
    join(savePath, "clean-threads.json"),
    JSON.stringify(results, null, 2)
  );
};

const script = async () => {
  let page = 1;
  let isNext = true;

  try {
    while (isNext) {
      const res = await getTweetAt(page);

      console.log("Get page", page, res.count);

      all.push(...res.results);

      const tmpThread = res.results.filter((t) => {
        return t.num_tweets > 1 && t.twitter_post_enabled === true;
      });

      threads.push(...tmpThread);

      isNext = !!res.next;
      page++;
    }
  } catch (e) {
    console.log("Error", e);
  }

  await save();
};

script();
