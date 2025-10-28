import { connect } from "mongoose";

interface DBObjectInterface {
  state?: number;
}

const dbObject: DBObjectInterface = {};

export const dbConnect = async (): Promise<void> => {
  const dbURI = process.env.DB_URI;

  if (!dbURI) {
    console.log("DB_URI is missing!");
    throw new Error("Internal server error!");
  }

  if (dbObject.state) {
    console.log("Already connected to database!");
    return;
  }

  try {
    const response = await connect(dbURI);
    dbObject.state = response.connection.readyState;

    console.log("Connected to database!");
  } catch (error) {
    console.log("Error on DB connection:", error);
    throw new Error("Internal server error!");
  }
};
