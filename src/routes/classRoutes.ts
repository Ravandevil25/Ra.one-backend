import express from "express";
import { protect } from "../middleware/utils/authMiddelware";
import { createClass, addStudentsToClass, getClassStudents, getMyClasses, manageClass } from "../controllers/classControllers";

const router = express.Router();

router.use(protect);


router.post("/create", createClass);
router.post("/:classId/add-students", addStudentsToClass);
router.get("/:classId/students", getClassStudents);
router.get("/my", getMyClasses);
// Manage (update) class details
router.put("/:classId/manage", manageClass);

export default router;
