import { readFile, writeFile, mkdir } from "fs/promises";
import { join } from "path";

const savePath = join(process.cwd(), "save");
const linkedinPath = join(savePath, "linkedin");
const postsFile = join(linkedinPath, "post.txt");
const cleanedFile = join(linkedinPath, "posts-cleaned.txt");

const cleanPosts = async () => {
  try {
    console.log("Reading post.txt file...");
    
    // Read the original posts file
    const content = await readFile(postsFile, "utf-8");
    
    console.log(`Original file size: ${content.length} characters`);
    
    // Clean the content:
    // 1. Remove all "---" separators
    // 2. Replace multiple line breaks with single spaces
    // 3. Remove extra whitespace
    const cleaned = content
      .replace(/---/g, "") // Remove all --- separators
      .replace(/\n+/g, " ") // Replace line breaks with spaces
      .replace(/\s+/g, " ") // Replace multiple spaces with single space
      .trim(); // Remove leading/trailing whitespace
    
    console.log(`Cleaned file size: ${cleaned.length} characters`);
    
    // Save the cleaned content
    await writeFile(cleanedFile, cleaned);
    
    console.log(`✅ Cleaned posts saved to: ${cleanedFile}`);
    console.log(`Removed ${content.length - cleaned.length} characters`);
    
  } catch (error) {
    if (error.code === "ENOENT") {
      console.log("❌ post.txt file not found. Please run the LinkedIn scraper first.");
    } else {
      console.log("❌ Error cleaning posts:", error);
    }
  }
};

cleanPosts().catch(console.error);