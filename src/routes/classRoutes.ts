import express from "express";
import { protect } from "../middleware/utils/authMiddleware";
import { createClass, addStudentsToClass, getClassStudents, getMyClasses } from "../controllers/classController";

const router = express.Router();

router.use(protect);


router.post("/create", createClass);
router.post("/:classId/add-students", addStudentsToClass);
router.get("/:classId/students", getClassStudents);
router.get("/my", getMyClasses);
// Manage (update) class details
const { manageClass } = require("../controllers/classController");
router.put("/:classId/manage", manageClass);

export default router;
