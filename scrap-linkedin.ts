import { writeFile, appendFile, mkdir, readFile, readdir, access } from "fs/promises";
import { join } from "path";
import { constants } from "fs";

type TypefullyTweet = {
  id: number;
  linkedin_v2_rich_text?: Array<{
    type: string;
    content?: Array<{
      type: string;
      content?: Array<{
        text: string;
        type: string;
      }>;
    }>;
  }>;
  linkedin_v2_post_enabled: boolean;
};

type ThreadsResponse = {
  next: string;
  previous: string;
  results: TypefullyTweet[];
};

const SessionId =
  process.env.TYPEFULLY_SESSION;

const getThreaadsUrl = (page: number) =>
  `https://api.typefully.com/threads/?status=1&page=${page}&Session=${SessionId}`;

const getIndividualPostUrl = (id: number) =>
  `https://api.typefully.com/threads/${id}/?Session=${SessionId}`;

const savePath = join(process.cwd(), "save");
const linkedinPath = join(savePath, "linkedin");
const postsPath = join(linkedinPath, "posts");
const globalPostFile = join(linkedinPath, "post.txt");

const extractLinkedInText = (richText: TypefullyTweet["linkedin_v2_rich_text"]): string => {
  if (!richText || !Array.isArray(richText)) return "";
  
  let text = "";
  
  for (const atom of richText) {
    if (atom.content && Array.isArray(atom.content)) {
      for (const paragraph of atom.content) {
        if (paragraph.content && Array.isArray(paragraph.content)) {
          for (const textNode of paragraph.content) {
            if (textNode.type === "text" && textNode.text) {
              text += textNode.text;
            }
          }
        }
        text += "\n";
      }
    }
    text += "\n";
  }
  
  return text.trim();
};

const checkIfPostExists = async (id: number): Promise<boolean> => {
  const postFile = join(postsPath, `post_${id}.txt`);
  try {
    await access(postFile, constants.F_OK);
    return true;
  } catch {
    return false;
  }
};

const fetchAndSaveIndividualPost = async (id: number): Promise<boolean> => {
  const postFile = join(postsPath, `post_${id}.txt`);
  
  // Check if post already exists
  if (await checkIfPostExists(id)) {
    console.log(`Post ${id}: Already exists, skipping API call`);
    // Still append to global file if it exists locally
    try {
      const content = await readFile(postFile, "utf-8");
      await appendFile(globalPostFile, content + "\n\n---\n\n");
      return true;
    } catch (error) {
      console.log(`Error reading existing post ${id}:`, error);
      return false;
    }
  }
  
  try {
    const response = await fetch(getIndividualPostUrl(id));
    if (!response.ok) {
      console.log(`Failed to fetch post ${id}: ${response.status}`);
      return false;
    }
    
    const post: TypefullyTweet = await response.json();
    
    if (!post.linkedin_v2_post_enabled || !post.linkedin_v2_rich_text) {
      console.log(`Post ${id}: No LinkedIn content, skipping`);
      return false;
    }
    
    const linkedinText = extractLinkedInText(post.linkedin_v2_rich_text);
    if (linkedinText) {
      // Save individual file
      await writeFile(postFile, linkedinText);
      
      // Immediately append to global file
      await appendFile(globalPostFile, linkedinText + "\n\n---\n\n");
      
      console.log(`Post ${id}: Saved ${linkedinText.length} characters to post_${id}.txt and added to global file`);
      return true;
    }
    
    return false;
  } catch (error) {
    console.log(`Error fetching post ${id}:`, error);
    return false;
  }
};

const createGlobalPostFile = async () => {
  console.log("Creating global post.txt file...");
  
  try {
    const files = await readdir(postsPath);
    const postFiles = files.filter(file => file.startsWith("post_") && file.endsWith(".txt"));
    
    // Clear the global file
    await writeFile(globalPostFile, "");
    
    for (const file of postFiles) {
      const filePath = join(postsPath, file);
      const content = await readFile(filePath, "utf-8");
      await appendFile(globalPostFile, content + "\n\n---\n\n");
    }
    
    console.log(`Created global post.txt with ${postFiles.length} posts`);
  } catch (error) {
    console.log("Error creating global post file:", error);
  }
};

const script = async () => {
  await mkdir(savePath, { recursive: true });
  await mkdir(linkedinPath, { recursive: true });
  await mkdir(postsPath, { recursive: true });
  
  // Get starting page from command line args
  const startPage = process.argv.includes('-p') 
    ? parseInt(process.argv[process.argv.indexOf('-p') + 1]) || 1 
    : 1;
  
  // Initialize/clear global post file only if starting from page 1
  if (startPage === 1) {
    await writeFile(globalPostFile, "");
    console.log("Initialized global post.txt file");
  } else {
    console.log(`Starting from page ${startPage}, appending to existing post.txt`);
  }
  
  let page = startPage;
  let totalPosts = 0;
  let processedPosts = 0;
  let skippedPosts = 0;
  
  while (true) {
    console.log(`Fetching page ${page}...`);
    
    try {
      const response = await fetch(getThreaadsUrl(page));
      if (!response.ok) {
        console.log(`Failed to fetch page ${page}: ${response.status}`);
        break;
      }
      
      const data: ThreadsResponse = await response.json();
      
      if (!data.results || data.results.length === 0) {
        console.log("No more results, stopping");
        break;
      }
      
      console.log(`Page ${page}: Found ${data.results.length} posts`);
      totalPosts += data.results.length;
      
      // Process posts in parallel with concurrency limit
      const BATCH_SIZE = 5; // Process 5 posts at a time
      const threads = data.results;
      
      for (let i = 0; i < threads.length; i += BATCH_SIZE) {
        const batch = threads.slice(i, i + BATCH_SIZE);
        
        const batchPromises = batch.map(async (thread) => {
          const wasAlreadyProcessed = await checkIfPostExists(thread.id);
          const saved = await fetchAndSaveIndividualPost(thread.id);
          
          return { saved, wasAlreadyProcessed };
        });
        
        const results = await Promise.all(batchPromises);
        
        // Update counters
        results.forEach(({ saved, wasAlreadyProcessed }) => {
          if (saved) {
            processedPosts++;
            if (wasAlreadyProcessed) {
              skippedPosts++;
            }
          }
        });
        
      }
      
      page++;
      
    } catch (error) {
      console.log(`Error on page ${page}:`, error);
      break;
    }
  }
  
  console.log(`\nCompleted! Processed ${processedPosts} LinkedIn posts out of ${totalPosts} total posts`);
  console.log(`Skipped ${skippedPosts} posts that already existed locally`);
  console.log(`Individual posts saved to: ${postsPath}`);
  console.log(`Global post file updated in real-time: ${globalPostFile}`);
};

script().catch(console.error);