import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import Teacher from "../../models/Admin";
import User from "../../models/User";

interface AuthRequest extends Request {
  teacher?: {
    id: string;
    email: string;
  };
}

interface StudentAuthRequest extends Request {
  student?: {
    id: string;
    email: string;
    isVerified: boolean;
  };
}

// Middleware to protect teacher routes (JWT verification)
export const protect = (req: AuthRequest, res: Response, next: NextFunction) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // Get token
      token = req.headers.authorization.split(" ")[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

      req.teacher = {
        id: decoded.id,
        email: decoded.email
      }; // store teacher data in request
      next();
    } catch (error) {
      return res.status(401).json({ message: "Not authorized, invalid token" });
    }
  }

  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }
};

// Middleware to verify teacher exists in database
export const verifyTeacher = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.teacher?.id) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    const teacher = await Teacher.findById(req.teacher.id);
    if (!teacher) {
      return res.status(401).json({ message: "Teacher not found" });
    }

    next();
  } catch (error) {
    return res.status(500).json({ message: "Error verifying teacher" });
  }
};

// Middleware to check if student is verified
export const checkStudentVerification = async (req: StudentAuthRequest, res: Response, next: NextFunction) => {
  try {
    const { enrollmentNumber } = req.params;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "enrollmentNumber is required" });
    }

    const student = await User.findOne({ enrollmentNumber });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    if (!student.isVerified) {
      return res.status(400).json({ 
        message: "Student email not verified. Please verify your email first." 
      });
    }

    req.student = {
      id: (student._id as any).toString(),
      email: student.email,
      isVerified: student.isVerified
    };

    next();
  } catch (error) {
    return res.status(500).json({ message: "Error checking student verification" });
  }
};

// Combined middleware for teacher authentication and verification
export const protectTeacher = [protect, verifyTeacher];

// Middleware to protect student routes (JWT verification for students)
export const studentProtect = (req: any, res: any, next: any) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

      // Attach student info to request
      req.student = {
        id: decoded.id,
        email: decoded.email,
        enrollmentNumber: decoded.enrollmentNumber
      };

      next();
    } catch (error) {
      return res.status(401).json({ message: 'Not authorized, invalid student token' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};
