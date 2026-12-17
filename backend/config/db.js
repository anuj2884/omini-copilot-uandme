import { MongoClient } from 'mongodb';
import settings from './settings.js';

class MockCollection {
    constructor() {
        this.data = [];
    }

    find(query = {}, projection = null) {
        const cursor = {
            data: [...this.data],
            sort(key, order) {
                this.data.sort((a, b) => {
                    const valA = a[key] || 0;
                    const valB = b[key] || 0;
                    // Sort order: 1 = asc, -1 = desc
                    const direction = order === -1 ? -1 : 1;
                    return valA > valB ? direction : -direction;
                });
                return this;
            },
            limit(count) {
                this.data = this.data.slice(0, count);
                return this;
            },
            async toArray() {
                return this.data;
            }
        };
        return cursor;
    }

    async insertOne(doc) {
        const newDoc = { ...doc, _id: Date.now() + Math.random().toString(36).substring(2, 7) };
        this.data.push(newDoc);
        return { insertedId: newDoc._id };
    }

    async deleteMany(query = {}) {
        const count = this.data.length;
        this.data = [];
        return { deletedCount: count };
    }
}

let chatCollection = null;

try {
    console.log("Connecting to MongoDB at:", settings.MONGO_URI);
    const client = new MongoClient(settings.MONGO_URI, {
        serverSelectionTimeoutMS: 2000 // fail fast if not running
    });
    await client.connect();
    const db = client.db('omni_copilot');
    chatCollection = db.collection('chats');
    console.log("Connected to MongoDB successfully");
} catch (e) {
    console.warn("Could not connect to MongoDB. Falling back to in-memory mock database.", e.message);
    chatCollection = new MockCollection();
}

export { chatCollection };
export default chatCollection;
