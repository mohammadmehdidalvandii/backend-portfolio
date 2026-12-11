import { timelineServices } from "../services/TimeLine.services";
import {Request , Response} from 'express';

export const timelineController = {
    async create(req:Request , res:Response){
        const data = req.body
        const timeline =  await timelineServices.createTimeline(data);
        res.status(201).json({
            status:'Successful',
            message:'Timeline created successfully ✅',
            data:timeline
        })
    },
    async update(req:Request , res:Response){
        const id = String(req.params.id);
        const updateData = {
            ...req.body
        };
        const timeline = await timelineServices.updateTimelineById(id , updateData);
        res.status(200).json({
            status:'Successful',
            message:'Timeline updated successfully ✅',
            data:timeline
        })
    },
    async delete(req:Request , res:Response){
        const id = String(req.params.id);
        await timelineServices.deleteTimelineById(id);
        res.status(200).json({
            status:'Successful',
            message:'Delete Timeline successfully ✅'
        })
    },
    async getById(req:Request , res:Response){
        const id = String(req.params.id);
        const timeline = await timelineServices.getTimelineById(id);
        res.status(200).json({
            status:'Successful',
            message:'Get timeline by id successfully ✅',
            data:timeline
        })
    },
    async getAllTimelines(_req:Request , res:Response){
        const timelines = await timelineServices.getTimelineAll();
        res.status(200).json({
            status:'Successful',
            message:'Get all timelines successfully ✅',
            data:timelines
        })
    }
}
